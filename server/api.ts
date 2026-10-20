// API REST com contas separadas para cirurgião e paciente.
// Usada pelo servidor de produção (server/index.ts) e montada como middleware no Vite em desenvolvimento.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { evaluateTriage } from '../src/lib/triage.ts'
import type { CheckInRecord, PatientInput, PatientRecord, Role, Session, SessionInfo } from '../src/types.ts'
import {
  SESSION_COOKIE,
  SESSION_DAYS,
  createRateLimiter,
  hashSecret,
  hashToken,
  newAccessCode,
  newSessionToken,
  parseCookies,
  sessionCookie,
  verifySecret,
} from './auth.ts'
import { openJsonDb, type DbData, type StoredPatient, type StoredSession } from './db.ts'
import { createSeed } from './seed.ts'
import {
  ValidationError,
  parseCheckInForm,
  parseLogin,
  parsePatientInput,
  parseSurgeonRegistration,
} from './validate.ts'

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const MAX_BODY = 1_000_000
/** Cabeçalho exigido em toda escrita: formulários de outros sites não conseguem enviá-lo (proteção CSRF). */
const CSRF_HEADER = 'x-odontopostop'

interface Ctx {
  req: IncomingMessage
  res: ServerResponse
  params: string[]
  session: StoredSession | null
  body: () => Promise<unknown>
}

type Handler = (ctx: Ctx) => Promise<unknown>

export interface ApiOptions {
  /** Permite POST /api/reset (restaurar dados de demonstração). Desligado em produção. */
  allowReset: boolean
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) throw new HttpError(413, 'Requisição muito grande')
    chunks.push(chunk as Buffer)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'JSON inválido')
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(status === 204 ? undefined : JSON.stringify(body))
}

const isSecure = (req: IncomingMessage) =>
  req.headers['x-forwarded-proto'] === 'https' || Boolean((req.socket as { encrypted?: boolean }).encrypted)

/** Telefones comparados sem o código do país. */
const normalizePhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '')
  return digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
}

/** Remove campos internos antes de enviar ao navegador. */
function toPublic({ surgeonId: _s, accessCodeHash: _a, ...patient }: StoredPatient, role: Role): PatientRecord {
  // Anotações internas da equipe nunca vão para o paciente.
  return role === 'paciente' ? { ...patient, notes: '' } : patient
}

/** Aplica os dados editados, preservando o histórico de doses das medicações que continuam na rotina. */
function applyInput(target: StoredPatient, input: PatientInput) {
  const previousDoses = new Map(target.routine.meds.map((m) => [m.id, m.takenAt]))
  Object.assign(target, input, { updatedAt: new Date().toISOString() })
  for (const med of target.routine.meds) {
    med.startDate = target.surgeryDate
    med.takenAt = previousDoses.get(med.id) ?? []
  }
}

export function createApi(dbPath: string, options: ApiOptions) {
  const db = openJsonDb(dbPath, createSeed)
  const loginLimiter = createRateLimiter(8, 15 * 60_000)

  // --- sessão ------------------------------------------------------------------------------

  function requireRole(ctx: Ctx, role: Role): string {
    if (!ctx.session) throw new HttpError(401, 'Faça login para continuar')
    if (ctx.session.role !== role) throw new HttpError(403, 'Acesso não permitido para este tipo de conta')
    return ctx.session.userId
  }

  async function startSession(ctx: Ctx, role: Role, userId: string) {
    const token = newSessionToken()
    const now = Date.now()
    await db.update((data) => {
      data.sessions = data.sessions.filter((s) => new Date(s.expiresAt).getTime() > now)
      data.sessions.push({
        tokenHash: hashToken(token),
        role,
        userId,
        expiresAt: new Date(now + SESSION_DAYS * 86_400_000).toISOString(),
      })
    })
    ctx.res.setHeader('Set-Cookie', sessionCookie(token, isSecure(ctx.req)))
  }

  function describeSession(data: DbData, session: StoredSession): SessionInfo {
    let info: Session
    if (session.role === 'cirurgiao') {
      const s = data.surgeons.find((x) => x.id === session.userId)
      if (!s) throw new HttpError(401, 'Sessão inválida')
      info = { role: 'cirurgiao', surgeon: { id: s.id, name: s.name, email: s.email, phone: s.phone } }
    } else {
      const p = data.patients.find((x) => x.id === session.userId)
      if (!p) throw new HttpError(401, 'Cadastro não encontrado. Fale com a clínica.')
      info = { role: 'paciente', patient: { id: p.id, name: p.name } }
    }
    return { session: info, canResetDemo: options.allowReset && session.role === 'cirurgiao' }
  }

  // --- helpers de dados ----------------------------------------------------------------------

  function ownPatient(data: DbData, surgeonId: string, id: string): StoredPatient {
    const patient = data.patients.find((p) => p.id === id && p.surgeonId === surgeonId)
    if (!patient) throw new HttpError(404, 'Paciente não encontrado')
    return patient
  }

  function selfPatient(data: DbData, ctx: Ctx): StoredPatient {
    const id = requireRole(ctx, 'paciente')
    const patient = data.patients.find((p) => p.id === id)
    if (!patient) throw new HttpError(401, 'Cadastro não encontrado. Fale com a clínica.')
    return patient
  }

  async function changeDose(ctx: Ctx, take: boolean) {
    const patient = await db.update((data) => {
      const p = selfPatient(data, ctx)
      const med = p.routine.meds.find((m) => m.id === ctx.params[0])
      if (!med) throw new HttpError(404, 'Medicação não encontrada')
      if (take) med.takenAt.unshift(new Date().toISOString())
      else med.takenAt.shift()
      return p
    })
    return toPublic(patient, 'paciente')
  }

  // --- rotas ---------------------------------------------------------------------------------

  const routes: [string, RegExp, Handler][] = [
    // Autenticação
    [
      'GET',
      /^\/auth\/me$/,
      async (ctx) => {
        if (!ctx.session) throw new HttpError(401, 'Não autenticado')
        return describeSession(await db.read(), ctx.session)
      },
    ],
    [
      'POST',
      /^\/auth\/login$/,
      async (ctx) => {
        const input = parseLogin(await ctx.body())
        const ip = ctx.req.socket.remoteAddress ?? '?'
        const key = `${ip}:${input.role === 'cirurgiao' ? input.email : normalizePhone(input.phone)}`
        if (loginLimiter.isBlocked(key)) throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos e tente de novo.')

        const data = await db.read()
        let userId: string | null = null
        if (input.role === 'cirurgiao') {
          const surgeon = data.surgeons.find((s) => s.email === input.email)
          if (surgeon && (await verifySecret(input.password, surgeon.passwordHash))) userId = surgeon.id
        } else {
          const phone = normalizePhone(input.phone)
          // O mesmo telefone pode ter mais de um cadastro (ex.: cirurgias diferentes); vale o código que bater.
          const candidates = data.patients
            .filter((p) => normalizePhone(p.phone) === phone)
            .sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'ativo' ? -1 : 1))
          for (const p of candidates) {
            if (await verifySecret(input.code, p.accessCodeHash)) {
              userId = p.id
              break
            }
          }
        }

        if (!userId) {
          loginLimiter.fail(key)
          throw new HttpError(
            401,
            input.role === 'cirurgiao' ? 'E-mail ou senha incorretos' : 'Telefone ou código de acesso incorretos',
          )
        }
        loginLimiter.clear(key)
        await startSession(ctx, input.role, userId)
        return describeSession(await db.read(), { role: input.role, userId, tokenHash: '', expiresAt: '' })
      },
    ],
    [
      'POST',
      /^\/auth\/register$/,
      async (ctx) => {
        const input = parseSurgeonRegistration(await ctx.body())
        const passwordHash = await hashSecret(input.password)
        const surgeon = await db.update((data) => {
          if (data.surgeons.some((s) => s.email === input.email)) throw new HttpError(409, 'Já existe uma conta com este e-mail')
          const record = {
            id: crypto.randomUUID(),
            name: input.name,
            email: input.email,
            phone: input.phone,
            passwordHash,
            createdAt: new Date().toISOString(),
          }
          data.surgeons.push(record)
          return record
        })
        await startSession(ctx, 'cirurgiao', surgeon.id)
        ctx.res.statusCode = 201
        return describeSession(await db.read(), { role: 'cirurgiao', userId: surgeon.id, tokenHash: '', expiresAt: '' })
      },
    ],
    [
      'POST',
      /^\/auth\/logout$/,
      async (ctx) => {
        const token = parseCookies(ctx.req.headers.cookie)[SESSION_COOKIE]
        if (token) {
          const tokenHash = hashToken(token)
          await db.update((data) => {
            data.sessions = data.sessions.filter((s) => s.tokenHash !== tokenHash)
          })
        }
        ctx.res.setHeader('Set-Cookie', sessionCookie(null, isSecure(ctx.req)))
        return null
      },
    ],

    // Cirurgião: gestão dos próprios pacientes
    [
      'GET',
      /^\/patients$/,
      async (ctx) => {
        const surgeonId = requireRole(ctx, 'cirurgiao')
        const { patients } = await db.read()
        return patients.filter((p) => p.surgeonId === surgeonId).map((p) => toPublic(p, 'cirurgiao'))
      },
    ],
    [
      'POST',
      /^\/patients$/,
      async (ctx) => {
        const surgeonId = requireRole(ctx, 'cirurgiao')
        const input = parsePatientInput(await ctx.body())
        const accessCode = newAccessCode()
        const accessCodeHash = await hashSecret(accessCode)
        const patient = await db.update((data) => {
          const now = new Date().toISOString()
          const record: StoredPatient = { ...input, id: crypto.randomUUID(), checkIns: [], createdAt: now, updatedAt: now, surgeonId, accessCodeHash }
          applyInput(record, input)
          data.patients.unshift(record)
          return record
        })
        ctx.res.statusCode = 201
        return { patient: toPublic(patient, 'cirurgiao'), accessCode }
      },
    ],
    [
      'GET',
      /^\/patients\/([\w-]+)$/,
      async (ctx) => toPublic(ownPatient(await db.read(), requireRole(ctx, 'cirurgiao'), ctx.params[0]), 'cirurgiao'),
    ],
    [
      'PUT',
      /^\/patients\/([\w-]+)$/,
      async (ctx) => {
        const surgeonId = requireRole(ctx, 'cirurgiao')
        const input = parsePatientInput(await ctx.body())
        const patient = await db.update((data) => {
          const record = ownPatient(data, surgeonId, ctx.params[0])
          applyInput(record, input)
          return record
        })
        return toPublic(patient, 'cirurgiao')
      },
    ],
    [
      'DELETE',
      /^\/patients\/([\w-]+)$/,
      async (ctx) => {
        const surgeonId = requireRole(ctx, 'cirurgiao')
        await db.update((data) => {
          const patient = ownPatient(data, surgeonId, ctx.params[0])
          data.patients = data.patients.filter((p) => p !== patient)
          data.sessions = data.sessions.filter((s) => s.userId !== patient.id)
        })
        ctx.res.statusCode = 204
        return null
      },
    ],
    [
      'POST',
      /^\/patients\/([\w-]+)\/access-code$/,
      async (ctx) => {
        const surgeonId = requireRole(ctx, 'cirurgiao')
        const accessCode = newAccessCode()
        const accessCodeHash = await hashSecret(accessCode)
        await db.update((data) => {
          const patient = ownPatient(data, surgeonId, ctx.params[0])
          patient.accessCodeHash = accessCodeHash
          // Um código novo encerra as sessões abertas com o código antigo.
          data.sessions = data.sessions.filter((s) => s.userId !== patient.id)
        })
        return { accessCode }
      },
    ],

    // Paciente: apenas o próprio cadastro
    ['GET', /^\/me\/patient$/, async (ctx) => toPublic(selfPatient(await db.read(), ctx), 'paciente')],
    [
      'POST',
      /^\/me\/checkins$/,
      async (ctx) => {
        const form = parseCheckInForm(await ctx.body())
        const result = await db.update((data) => {
          const patient = selfPatient(data, ctx)
          const record: CheckInRecord = {
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            form,
            triage: evaluateTriage(form),
          }
          patient.checkIns.unshift(record)
          return { patient: toPublic(patient, 'paciente'), record }
        })
        ctx.res.statusCode = 201
        return result
      },
    ],
    ['POST', /^\/me\/meds\/([\w-]+)\/doses$/, (ctx) => changeDose(ctx, true)],
    ['DELETE', /^\/me\/meds\/([\w-]+)\/doses$/, (ctx) => changeDose(ctx, false)],

    // Demonstração
    [
      'POST',
      /^\/reset$/,
      async (ctx) => {
        requireRole(ctx, 'cirurgiao')
        if (!options.allowReset) throw new HttpError(404, 'Rota não encontrada')
        const seed = await createSeed()
        await db.update((data) => Object.assign(data, seed))
        // A sessão atual deixou de existir junto com os dados antigos.
        ctx.res.setHeader('Set-Cookie', sessionCookie(null, isSecure(ctx.req)))
        return null
      },
    ],
  ]

  /** Responde à requisição se ela for da API; retorna false caso contrário. */
  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/')) return false
    const path = url.pathname.slice(4)
    const method = req.method ?? 'GET'

    try {
      if (method !== 'GET' && req.headers[CSRF_HEADER] !== '1') throw new HttpError(403, 'Requisição bloqueada')

      const route = routes.find(([m, pattern]) => m === method && pattern.test(path))
      if (!route) throw new HttpError(404, 'Rota não encontrada')

      const token = parseCookies(req.headers.cookie)[SESSION_COOKIE]
      let session: StoredSession | null = null
      if (token) {
        const tokenHash = hashToken(token)
        const found = (await db.read()).sessions.find((s) => s.tokenHash === tokenHash)
        if (found && new Date(found.expiresAt).getTime() > Date.now()) session = found
      }

      const params = route[1].exec(path)!.slice(1)
      const result = await route[2]({ req, res, params, session, body: () => readJson(req) })
      const status = res.statusCode === 200 && result === null ? 204 : res.statusCode
      send(res, status, result)
    } catch (err) {
      if (err instanceof ValidationError) send(res, 400, { error: 'Dados inválidos', details: err.errors })
      else if (err instanceof HttpError) send(res, err.status, { error: err.message })
      else {
        console.error(err)
        send(res, 500, { error: 'Erro interno do servidor' })
      }
    }
    return true
  }
}
