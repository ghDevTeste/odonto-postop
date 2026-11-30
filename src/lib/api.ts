// "API" do app: o mesmo contrato que antes falava com o servidor, agora executado no próprio navegador
// sobre o banco JSON (ver db.ts). Não há backend: o app é 100% estático (GitHub Pages).
import type { CheckInRecord, PatientInput, PatientRecord, Role, Session, SessionInfo } from '../types'
import { ApiError } from './apiError'
import { hashSecret, newAccessCode, verifySecret } from './crypto'
import { exportDb, importDb, isValidPatient, mergePatient, readDb, resetDb, syncBaseline, updateDb } from './db'
import type { DbData, StoredPatient } from './dbTypes'
import { decodeShare, encodeShare, shareLink } from './share'
import { evaluateTriage } from './triage'
import { ValidationError, parseCheckInForm, parseLogin, parsePatientInput, parseSurgeonRegistration } from './validate'

export { ApiError }

/** Chamado quando a sessão deixa de valer (ex.: cadastro removido), para levar o usuário de volta ao login. */
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

// --- sessão (fica só neste aparelho) ------------------------------------------------------------

const SESSION_KEY = 'odontopostop:session'
interface StoredSession {
  role: Role
  userId: string
}

function readSession(): StoredSession | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as StoredSession | null
    return value && (value.role === 'cirurgiao' || value.role === 'paciente') && typeof value.userId === 'string' ? value : null
  } catch {
    return null
  }
}

function writeSession(session: StoredSession | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    throw new ApiError(0, 'Seu navegador está bloqueando o salvamento de dados (por exemplo, em aba anônima). Abra o app em uma aba normal.')
  }
}

function requireRole(role: Role): string {
  const session = readSession()
  if (!session) throw new ApiError(401, 'Entre na sua conta para continuar')
  if (session.role !== role) throw new ApiError(403, 'Acesso não permitido para este tipo de conta')
  return session.userId
}

function describeSession(data: DbData, { role, userId }: StoredSession): SessionInfo {
  let info: Session
  if (role === 'cirurgiao') {
    const s = data.surgeons.find((x) => x.id === userId)
    if (!s) throw new ApiError(401, 'Sua sessão não é mais válida. Entre novamente.')
    info = { role, surgeon: { id: s.id, name: s.name, email: s.email, phone: s.phone } }
  } else {
    const p = data.patients.find((x) => x.id === userId)
    if (!p) throw new ApiError(401, 'Cadastro não encontrado. Fale com a clínica.')
    info = { role, patient: { id: p.id, name: p.name } }
  }
  return { session: info }
}

// --- helpers de dados -----------------------------------------------------------------------------

/** Telefones comparados sem o código do país. */
const normalizePhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '')
  return digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
}

/** Remove campos internos antes de entregar às telas. */
function toPublic({ surgeonId: _s, accessCodeHash: _a, ...patient }: StoredPatient, role: Role): PatientRecord {
  // Anotações internas da equipe nunca aparecem para o paciente.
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

function ownPatient(data: DbData, surgeonId: string, id: string): StoredPatient {
  const patient = data.patients.find((p) => p.id === id && p.surgeonId === surgeonId)
  if (!patient) throw new ApiError(404, 'Paciente não encontrado')
  return patient
}

function selfPatient(data: DbData): StoredPatient {
  const id = requireRole('paciente')
  const patient = data.patients.find((p) => p.id === id)
  if (!patient) throw new ApiError(401, 'Cadastro não encontrado. Fale com a clínica.')
  return patient
}

function changeDose(medId: string, take: boolean) {
  return run(() =>
    updateDb((data) => {
      const p = selfPatient(data)
      const med = p.routine.meds.find((m) => m.id === medId)
      if (!med) throw new ApiError(404, 'Medicação não encontrada')
      if (take) med.takenAt.unshift(new Date().toISOString())
      else med.takenAt.shift()
      return toPublic(p, 'paciente')
    }),
  )
}

/** Confere o db.json publicado; true se a conferência terminou (false: sem rede). */
const refreshed = () => syncBaseline().then(() => true, () => false)

/** Executa uma operação traduzindo erros de validação e tratando sessão inválida. */
async function run<T>(task: () => Promise<T>, { auth = false } = {}): Promise<T> {
  try {
    return await task()
  } catch (err) {
    if (err instanceof ValidationError) throw new ApiError(400, 'Dados inválidos', err.errors)
    if (err instanceof ApiError && err.status === 401 && !auth) {
      // Cadastro removido ou sessão inválida: encerra também a sessão guardada no aparelho.
      writeSession(null)
      onUnauthorized?.()
    }
    throw err
  }
}

const newId = () => crypto.randomUUID()

/** Resultado de abrir um link recebido. */
export type ReceiveResult =
  | { kind: 'patient'; name: string; phone: string }
  | { kind: 'checkin'; name: string; patientId: string; added: number }

const MAX_SHARED_CHECKINS = 10
const MAX_SHARED_DOSES = 30

export interface NewPatientResult {
  patient: PatientRecord
  accessCode: string
}

export const api = {
  auth: {
    me: () =>
      run(
        async () => {
          const session = readSession()
          if (!session) throw new ApiError(401, 'Não autenticado')
          return describeSession(await readDb(), session)
        },
        { auth: true },
      ),

    loginSurgeon: (email: string, password: string) =>
      run(
        async () => {
          const input = parseLogin({ role: 'cirurgiao', email, password })
          if (input.role !== 'cirurgiao') throw new ApiError(400, 'Login inválido')
          const find = async (data: DbData) => {
            const found = data.surgeons.find((s) => s.email === input.email)
            return found && (await verifySecret(input.password, found.passwordHash)) ? found : null
          }
          let data = await readDb()
          let surgeon = await find(data)
          if (!surgeon && (await refreshed())) {
            data = await readDb()
            surgeon = await find(data)
          }
          if (!surgeon) throw new ApiError(401, 'E-mail ou senha incorretos')
          const session: StoredSession = { role: 'cirurgiao', userId: surgeon.id }
          writeSession(session)
          return describeSession(data, session)
        },
        { auth: true },
      ),

    loginPatient: (phone: string, code: string) =>
      run(
        async () => {
          const input = parseLogin({ role: 'paciente', phone, code })
          if (input.role !== 'paciente') throw new ApiError(400, 'Login inválido')
          const wanted = normalizePhone(input.phone)
          const find = async (data: DbData) => {
            // O mesmo telefone pode ter mais de um cadastro (ex.: cirurgias diferentes); vale o código que bater.
            const candidates = data.patients
              .filter((p) => normalizePhone(p.phone) === wanted)
              .sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'ativo' ? -1 : 1))
            for (const p of candidates) if (await verifySecret(input.code, p.accessCodeHash)) return p
            return null
          }
          let data = await readDb()
          let patient = await find(data)
          // Pode haver um db.json mais novo (cadastro recém-publicado): busca de novo antes de recusar.
          if (!patient && (await refreshed())) {
            data = await readDb()
            patient = await find(data)
          }
          if (!patient) throw new ApiError(401, 'Telefone ou código de acesso incorretos')
          const session: StoredSession = { role: 'paciente', userId: patient.id }
          writeSession(session)
          return describeSession(data, session)
        },
        { auth: true },
      ),

    register: (input: { name: string; email: string; phone: string; password: string }) =>
      run(
        async () => {
          const parsed = parseSurgeonRegistration(input)
          const passwordHash = await hashSecret(parsed.password)
          const surgeon = await updateDb((data) => {
            if (data.surgeons.some((s) => s.email === parsed.email)) throw new ApiError(409, 'Já existe uma conta com este e-mail')
            const record = {
              id: newId(),
              name: parsed.name,
              email: parsed.email,
              phone: parsed.phone,
              passwordHash,
              createdAt: new Date().toISOString(),
            }
            data.surgeons.push(record)
            return record
          })
          const session: StoredSession = { role: 'cirurgiao', userId: surgeon.id }
          writeSession(session)
          return describeSession(await readDb(), session)
        },
        { auth: true },
      ),

    logout: async () => writeSession(null),
  },

  /** Conta de cirurgião. */
  surgeon: {
    listPatients: () =>
      run(async () => {
        const surgeonId = requireRole('cirurgiao')
        const { patients } = await readDb()
        return patients.filter((p) => p.surgeonId === surgeonId).map((p) => toPublic(p, 'cirurgiao'))
      }),

    createPatient: (body: PatientInput) =>
      run(async (): Promise<NewPatientResult> => {
        const surgeonId = requireRole('cirurgiao')
        const input = parsePatientInput(body)
        const accessCode = newAccessCode()
        const accessCodeHash = await hashSecret(accessCode)
        const patient = await updateDb((data) => {
          const now = new Date().toISOString()
          const record: StoredPatient = { ...input, id: newId(), checkIns: [], createdAt: now, updatedAt: now, surgeonId, accessCodeHash }
          applyInput(record, input)
          data.patients.unshift(record)
          return record
        })
        return { patient: toPublic(patient, 'cirurgiao'), accessCode }
      }),

    updatePatient: (id: string, body: PatientInput) =>
      run(async () => {
        const surgeonId = requireRole('cirurgiao')
        const input = parsePatientInput(body)
        const patient = await updateDb((data) => {
          const record = ownPatient(data, surgeonId, id)
          applyInput(record, input)
          return record
        })
        return toPublic(patient, 'cirurgiao')
      }),

    deletePatient: (id: string) =>
      run(async () => {
        const surgeonId = requireRole('cirurgiao')
        await updateDb((data) => {
          const patient = ownPatient(data, surgeonId, id)
          data.patients = data.patients.filter((p) => p !== patient)
          data.deleted.push(patient.id)
        })
      }),

    newAccessCode: (id: string) =>
      run(async () => {
        const surgeonId = requireRole('cirurgiao')
        const accessCode = newAccessCode()
        const accessCodeHash = await hashSecret(accessCode)
        await updateDb((data) => {
          const patient = ownPatient(data, surgeonId, id)
          patient.accessCodeHash = accessCodeHash
          // Sem isto, um db.json publicado com o mesmo updatedAt traria o código antigo de volta ao mesclar.
          patient.updatedAt = new Date().toISOString()
        })
        return { accessCode }
      }),
  },

  /** Conta de paciente (sempre o próprio cadastro). */
  me: {
    patient: () =>
      run(async () => {
        requireRole('paciente')
        return toPublic(selfPatient(await readDb()), 'paciente')
      }),

    addCheckIn: (body: unknown) =>
      run(async () => {
        const form = parseCheckInForm(body)
        return updateDb((data) => {
          const patient = selfPatient(data)
          const record: CheckInRecord = {
            id: newId(),
            createdAt: new Date().toISOString(),
            form,
            triage: evaluateTriage(form),
          }
          patient.checkIns.unshift(record)
          return { patient: toPublic(patient, 'paciente'), record }
        })
      }),

    takeDose: (medId: string) => changeDose(medId, true),
    undoDose: (medId: string) => changeDose(medId, false),
  },

  /** Compartilhamento por link (WhatsApp, e-mail…), sem servidor. */
  share: {
    /** Cirurgião → paciente: link com o cadastro e a rotina (as anotações internas não vão). */
    patientLink: (id: string) =>
      run(async () => {
        const surgeonId = requireRole('cirurgiao')
        const patient = ownPatient(await readDb(), surgeonId, id)
        return shareLink(await encodeShare({ t: 'patient', patient: { ...patient, notes: '' } }))
      }),

    /** Paciente → cirurgião: link com os check-ins e as doses mais recentes. */
    progressLink: () =>
      run(async () => {
        const patient = selfPatient(await readDb())
        const doses = Object.fromEntries(patient.routine.meds.map((m) => [m.id, m.takenAt.slice(0, MAX_SHARED_DOSES)]))
        return shareLink(
          await encodeShare({
            t: 'checkin',
            patientId: patient.id,
            patientName: patient.name,
            checkIns: patient.checkIns.slice(0, MAX_SHARED_CHECKINS),
            doses,
          }),
        )
      }),

    /** Abre um link recebido e junta o conteúdo aos dados deste aparelho. */
    receive: (token: string) =>
      run(async (): Promise<ReceiveResult> => {
        const payload = await decodeShare(token)

        if (payload.t === 'patient') {
          const incoming = payload.patient
          if (!isValidPatient(incoming)) throw new ApiError(400, 'Este link está incompleto ou danificado. Peça para enviarem de novo.')
          await updateDb((data) => {
            const index = data.patients.findIndex((p) => p.id === incoming.id)
            if (index < 0) data.patients.push(structuredClone(incoming))
            else data.patients[index] = mergePatient(data.patients[index], incoming)
            data.deleted = data.deleted.filter((id) => id !== incoming.id)
          })
          return { kind: 'patient', name: incoming.name, phone: incoming.phone }
        }

        const surgeonId = readSession()?.role === 'cirurgiao' ? readSession()!.userId : null
        if (!surgeonId) throw new ApiError(401, 'Entre na conta de cirurgião para receber este check-in.')
        const added = await updateDb((data) => {
          const patient = data.patients.find((p) => p.id === payload.patientId && p.surgeonId === surgeonId)
          if (!patient) {
            throw new ApiError(
              404,
              'Este paciente não está cadastrado neste aparelho. Se você usa o app instalado, abra-o e use "Receber check-in" colando a mensagem.',
            )
          }
          const known = new Set(patient.checkIns.map((c) => c.id))
          const fresh: CheckInRecord[] = []
          for (const c of (Array.isArray(payload.checkIns) ? payload.checkIns : []).slice(0, MAX_SHARED_CHECKINS)) {
            if (typeof c?.id !== 'string' || known.has(c.id) || Number.isNaN(new Date(c.createdAt).getTime())) continue
            // A triagem é recalculada aqui: o resultado do link não é confiável por si só.
            const form = parseCheckInForm(c.form)
            fresh.push({ id: c.id, createdAt: new Date(c.createdAt).toISOString(), form, triage: evaluateTriage(form) })
          }
          patient.checkIns = [...fresh, ...patient.checkIns].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          for (const med of patient.routine.meds) {
            const sent = payload.doses?.[med.id]
            if (!Array.isArray(sent)) continue
            const valid = sent.filter((t) => typeof t === 'string' && !Number.isNaN(new Date(t).getTime())).slice(0, MAX_SHARED_DOSES)
            med.takenAt = [...new Set([...med.takenAt, ...valid])].sort((a, b) => b.localeCompare(a))
          }
          return fresh.length
        })
        return { kind: 'checkin', name: payload.patientName, patientId: payload.patientId, added }
      }, { auth: true }),
  },

  /** Banco de dados do aparelho: exportar/importar o JSON e voltar ao db.json do site. */
  data: {
    exportJson: () => run(exportDb),
    importJson: (text: string) =>
      run(async () => {
        importDb(text)
        writeSession(null)
      }),
    reset: () =>
      run(async () => {
        await resetDb()
        writeSession(null)
      }),
  },
}
