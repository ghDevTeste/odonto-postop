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
    throw new ApiError(0, 'Este navegador bloqueou o armazenamento local, necessário para o app funcionar.')
  }
  if (!text) return null
  try {
    const data = JSON.parse(text) as DbData
    return data.version === DB_VERSION ? data : null
  } catch {
    return null
  }
}

function writeStored(data: DbData, baseRevision?: string) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(data))
    if (baseRevision) localStorage.setItem(BASE_REVISION_KEY, baseRevision)
  } catch {
    throw new ApiError(0, 'Não foi possível salvar no navegador (armazenamento cheio ou bloqueado).')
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
    res = await fetch(`${import.meta.env.BASE_URL}db.json`, { cache: 'no-cache' })
  } catch {
    throw new ApiError(0, 'Sem conexão para carregar os dados. Verifique a internet e tente de novo.')
  }
  if (res.status === 404) return null
  if (!res.ok) throw new ApiError(res.status, `Não foi possível carregar o db.json (erro ${res.status}).`)
  const data = parseDb(await res.json().catch(() => null))
  return data.demo ? rebaseDates(data) : data
}

/** Valida um documento vindo de arquivo (db.json do site ou importado pelo cirurgião). */
export function parseDb(value: unknown): DbData {
  const v = value as Partial<DbData> | null
  if (!v || typeof v !== 'object' || v.version !== DB_VERSION || !Array.isArray(v.surgeons) || !Array.isArray(v.patients)) {
    throw new ApiError(400, 'Arquivo inválido: não é um db.json do OdontoPost-Op.')
  }
  return {
    version: DB_VERSION,
    revision: typeof v.revision === 'string' ? v.revision : new Date().toISOString(),
    demo: v.demo === true,
    surgeons: v.surgeons,
    patients: v.patients,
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

/** Une o db.json publicado ao banco do aparelho: o cadastro mais recente vence; check-ins e doses de ambos são mantidos. */
function mergeBaseline(local: DbData, base: DbData): DbData {
  const merged: DbData = structuredClone(local)
  for (const s of base.surgeons) {
    if (!merged.surgeons.some((x) => x.id === s.id)) merged.surgeons.push(structuredClone(s))
  }
  for (const incoming of base.patients) {
    const index = merged.patients.findIndex((p) => p.id === incoming.id)
    if (index < 0) {
      merged.patients.push(structuredClone(incoming))
      continue
    }
    const mine = merged.patients[index]
    const winner: StoredPatient = structuredClone(incoming.updatedAt >= mine.updatedAt ? incoming : mine)
    const checkIns = new Map([...incoming.checkIns, ...mine.checkIns].map((c) => [c.id, c]))
    winner.checkIns = [...checkIns.values()].sort((a, b) => byNewest(a.createdAt, b.createdAt))
    for (const med of winner.routine.meds) {
      const doses = [...(incoming.routine.meds.find((m) => m.id === med.id)?.takenAt ?? []), ...(mine.routine.meds.find((m) => m.id === med.id)?.takenAt ?? [])]
      med.takenAt = [...new Set(doses)].sort(byNewest)
    }
    merged.patients[index] = winner
  }
  return merged
}

let ready: Promise<void> | null = null

/** Garante que o banco do aparelho existe e está atualizado com o db.json publicado (uma vez por carregamento). */
function ensure(): Promise<void> {
  ready ??= (async () => {
    const local = readStored()
    try {
      const base = await fetchBaseline()
      if (!local) writeStored(base ?? emptyDb(), base?.revision)
      else if (base && base.revision !== storedBaseRevision()) writeStored(mergeBaseline(local, base), base.revision)
    } catch (err) {
      // Sem rede, o app continua com os dados já salvos no aparelho.
      if (!local) throw err
    }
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
    throw new ApiError(400, 'Arquivo inválido: não é um JSON.')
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
