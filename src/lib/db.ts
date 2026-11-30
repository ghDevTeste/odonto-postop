// "Banco de dados" do app: um único documento JSON (o mesmo formato do public/db.json).
//
// O GitHub Pages só serve arquivos, então o db.json publicado é o ponto de partida (somente leitura) e
// as alterações feitas no aparelho ficam no localStorage. Sempre que o site publica um db.json novo
// (campo `revision` diferente), ele é mesclado ao que já existe no aparelho, sem perder o histórico local.
import { ApiError } from './apiError'
import { DB_VERSION, emptyDb, type DbData, type StoredPatient } from './dbTypes'

const DB_KEY = 'odontopostop:db'
const BASE_REVISION_KEY = 'odontopostop:base-revision'

const DAY = 86_400_000
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

function readStored(): DbData | null {
  let text: string | null
  try {
    text = localStorage.getItem(DB_KEY)
  } catch {
    throw new ApiError(0, 'Seu navegador está bloqueando o salvamento de dados (por exemplo, em aba anônima). Abra o app em uma aba normal.')
  }
  if (!text) return null
  try {
    const data = JSON.parse(text) as DbData
    if (data.version !== DB_VERSION) return null
    data.deleted ??= []
    return data
  } catch {
    return null
  }
}

function writeStored(data: DbData, baseRevision?: string) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(data))
    if (baseRevision) localStorage.setItem(BASE_REVISION_KEY, baseRevision)
  } catch {
    throw new ApiError(0, 'Não foi possível salvar: a memória do aparelho está cheia ou o navegador bloqueou o salvamento.')
  }
}

const storedBaseRevision = () => {
  try {
    return localStorage.getItem(BASE_REVISION_KEY)
  } catch {
    return null
  }
}

/** Baixa o db.json publicado com o site. `null` se o arquivo não existir. */
async function fetchBaseline(): Promise<DbData | null> {
  let res: Response
  try {
    res = await fetch(`${import.meta.env.BASE_URL}db.json`, { cache: 'no-cache', signal: AbortSignal.timeout(8000) })
  } catch {
    throw new ApiError(0, 'Sem conexão para carregar os dados. Verifique a internet e tente de novo.')
  }
  if (res.status === 404) return null
  if (!res.ok) throw new ApiError(res.status, `Não foi possível carregar os dados do site (erro ${res.status}). Tente de novo em alguns minutos.`)
  const data = parseDb(await res.json().catch(() => null))
  return data.demo ? rebaseDates(data) : data
}

/** Confere se um cadastro de paciente tem a estrutura que as telas esperam. */
export function isValidPatient(p: StoredPatient | null | undefined): p is StoredPatient {
  const isText = (x: unknown) => typeof x === 'string'
  return Boolean(
    p &&
      isText(p.id) &&
      isText(p.name) &&
      isText(p.phone) &&
      isText(p.surgeonId) &&
      isText(p.accessCodeHash) &&
      Array.isArray(p.checkIns) &&
      Array.isArray(p.routine?.meds) &&
      p.routine.meds.every((m) => Array.isArray(m.takenAt)) &&
      Array.isArray(p.routine.careTips),
  )
}

/** Valida um documento vindo de arquivo (db.json do site ou importado pelo cirurgião). */
export function parseDb(value: unknown): DbData {
  const v = value as Partial<DbData> | null
  if (!v || typeof v !== 'object' || v.version !== DB_VERSION || !Array.isArray(v.surgeons) || !Array.isArray(v.patients)) {
    throw new ApiError(400, 'Este arquivo não é uma cópia de dados do OdontoPost-Op.')
  }
  const isText = (x: unknown) => typeof x === 'string'
  const surgeonsOk = v.surgeons.every((s) => s && isText(s.id) && isText(s.name) && isText(s.email) && isText(s.passwordHash))
  if (!surgeonsOk || !v.patients.every(isValidPatient)) throw new ApiError(400, 'Este arquivo parece danificado ou incompleto.')
  return {
    version: DB_VERSION,
    revision: typeof v.revision === 'string' ? v.revision : new Date().toISOString(),
    demo: v.demo === true,
    surgeons: v.surgeons,
    patients: v.patients,
    deleted: Array.isArray(v.deleted) ? v.deleted.filter(isText) : [],
  }
}

/** Dados de demonstração envelhecem: desloca todas as datas para que pareçam recentes ao carregar. */
function rebaseDates(data: DbData): DbData {
  const delta = Date.now() - new Date(data.revision).getTime()
  if (!(delta > 0)) return data
  const shift = (value: unknown, key?: string): unknown => {
    if (typeof value === 'string') {
      if (ISO_DATETIME.test(value)) return new Date(new Date(value).getTime() + delta).toISOString()
      if (key === 'returnVisit') return new Date(new Date(`${value}T12:00:00Z`).getTime() + Math.round(delta / DAY) * DAY).toISOString().slice(0, 10)
      return value
    }
    if (Array.isArray(value)) return value.map((item) => shift(item))
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, item]) => [k, shift(item, k)]))
    }
    return value
  }
  // A `revision` original é mantida: ela identifica o arquivo publicado, não o momento do deslocamento.
  return { ...(shift(data) as DbData), revision: data.revision }
}

const byNewest = (a: string, b: string) => b.localeCompare(a)

/**
 * Junta duas cópias do mesmo paciente: o cadastro/rotina mais recente vence, e os check-ins e as doses
 * registrados em qualquer uma delas são mantidos.
 */
export function mergePatient(mine: StoredPatient, incoming: StoredPatient): StoredPatient {
  const winner: StoredPatient = structuredClone(incoming.updatedAt >= mine.updatedAt ? incoming : mine)
  const checkIns = new Map([...incoming.checkIns, ...mine.checkIns].map((c) => [c.id, c]))
  winner.checkIns = [...checkIns.values()].sort((a, b) => byNewest(a.createdAt, b.createdAt))
  for (const med of winner.routine.meds) {
    const doses = [
      ...(incoming.routine.meds.find((m) => m.id === med.id)?.takenAt ?? []),
      ...(mine.routine.meds.find((m) => m.id === med.id)?.takenAt ?? []),
    ]
    med.takenAt = [...new Set(doses)].sort(byNewest)
  }
  return winner
}

/** Une o db.json publicado ao banco do aparelho: o cadastro mais recente vence; check-ins e doses de ambos são mantidos. */
function mergeBaseline(local: DbData, base: DbData): DbData {
  const merged: DbData = structuredClone(local)
  merged.deleted = [...new Set([...local.deleted, ...base.deleted])]
  for (const s of base.surgeons) {
    if (!merged.surgeons.some((x) => x.id === s.id)) merged.surgeons.push(structuredClone(s))
  }
  for (const incoming of base.patients) {
    const index = merged.patients.findIndex((p) => p.id === incoming.id)
    if (index < 0) merged.patients.push(structuredClone(incoming))
    else merged.patients[index] = mergePatient(merged.patients[index], incoming)
  }
  // Pacientes excluídos (aqui ou no db.json publicado) não voltam.
  merged.patients = merged.patients.filter((p) => !merged.deleted.includes(p.id))
  return merged
}

/**
 * Baixa o db.json publicado e o mescla ao banco do aparelho (se for uma versão nova).
 * O banco local é relido depois do download, na mesma etapa síncrona que grava, para não
 * sobrescrever alterações feitas por outra aba enquanto o arquivo baixava.
 */
export async function syncBaseline(): Promise<void> {
  const base = await fetchBaseline()
  const local = readStored()
  if (!local) writeStored(base ?? emptyDb(), base?.revision)
  else if (base && base.revision !== storedBaseRevision()) writeStored(mergeBaseline(local, base), base.revision)
}

let ready: Promise<void> | null = null

/**
 * Garante que o banco do aparelho existe. Com dados já salvos o app abre na hora e o db.json
 * publicado é conferido em segundo plano; no primeiro uso é preciso baixá-lo antes.
 */
function ensure(): Promise<void> {
  ready ??= (async () => {
    if (readStored()) {
      void syncBaseline().catch(() => {}) // sem rede, segue com os dados do aparelho
      return
    }
    await syncBaseline()
  })().catch((err) => {
    ready = null
    throw err
  })
  return ready
}

export async function readDb(): Promise<DbData> {
  await ensure()
  return readStored() ?? emptyDb()
}

/** Altera o banco de forma atômica: `fn` é síncrona e, se lançar erro, nada é gravado. */
export async function updateDb<T>(fn: (data: DbData) => T): Promise<T> {
  await ensure()
  const data = structuredClone(readStored() ?? emptyDb())
  const result = fn(data)
  writeStored(data)
  return result
}

/** Descarta as alterações do aparelho e volta ao db.json publicado com o site. */
export async function resetDb(): Promise<void> {
  const base = await fetchBaseline()
  writeStored(base ?? emptyDb(), base?.revision)
}

/** Substitui o banco do aparelho por um arquivo importado. */
export function importDb(text: string) {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new ApiError(400, 'Não foi possível ler este arquivo. Escolha o arquivo de dados salvo pelo app.')
  }
  const data = parseDb(value)
  writeStored(data, data.revision)
  ready = Promise.resolve()
}

/** Conteúdo atual do banco, pronto para ser salvo como public/db.json. */
export async function exportDb(): Promise<string> {
  const data = await readDb()
  return JSON.stringify({ ...data, demo: false, revision: new Date().toISOString() }, null, 2) + '\n'
}
