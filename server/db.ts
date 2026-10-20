// Mini banco de dados em um arquivo JSON.
// Mantém os dados em memória e grava de forma atômica (arquivo temporário + rename),
// com as escritas enfileiradas para nunca se sobreporem.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { PatientRecord, Role } from '../src/types.ts'

export const DB_VERSION = 2

export interface StoredSurgeon {
  id: string
  name: string
  email: string
  phone: string
  passwordHash: string
  createdAt: string
}

export interface StoredPatient extends PatientRecord {
  /** Cirurgião dono do cadastro; cada cirurgião só enxerga os próprios pacientes. */
  surgeonId: string
  accessCodeHash: string
}

export interface StoredSession {
  tokenHash: string
  role: Role
  userId: string
  expiresAt: string
}

export interface DbData {
  version: typeof DB_VERSION
  surgeons: StoredSurgeon[]
  patients: StoredPatient[]
  sessions: StoredSession[]
}

export interface JsonDb {
  read: () => Promise<DbData>
  /** Executa `fn` sobre os dados e grava o resultado. */
  update: <T>(fn: (data: DbData) => T | Promise<T>) => Promise<T>
}

/** Banco em arquivo local (desenvolvimento e servidores com disco permanente). */
export function openJsonDb(path: string, seed: () => Promise<DbData>): JsonDb {
  let cache: DbData | null = null
  let queue: Promise<unknown> = Promise.resolve()

  async function persist(data: DbData) {
    await mkdir(dirname(path), { recursive: true })
    const tmp = `${path}.tmp`
    await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
    await rename(tmp, path)
  }

  async function load(): Promise<DbData> {
    if (cache) return cache
    let stored: DbData | null = null
    try {
      stored = JSON.parse(await readFile(path, 'utf8')) as DbData
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    }
    if (stored && stored.version !== DB_VERSION) {
      // Formato antigo (sem contas): os dados eram só de demonstração, então o banco é recriado.
      await rename(path, `${path}.v${stored.version ?? 1}.bak`)
      console.warn(`db.json em formato antigo; backup salvo e banco recriado.`)
      stored = null
    }
    if (!stored) {
      stored = await seed()
      await persist(stored)
    }
    cache = stored
    return cache
  }

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task)
    queue = run.catch(() => {})
    return run
  }

  return {
    read: () => enqueue(load),
    update: (fn) =>
      enqueue(async () => {
        const data = await load()
        const result = await fn(data)
        await persist(data)
        return result
      }),
  }
}

/** O mínimo de um cliente Redis (ex.: @upstash/redis) que o banco precisa. */
export interface RedisLike {
  mget: (keys: string[]) => Promise<(string | null)[]>
  eval: (script: string, keys: string[], args: string[]) => Promise<unknown>
}

// Grava o documento só se a revisão não mudou desde a leitura (compare-and-set atômico no Redis).
const COMPARE_AND_SET = `
local current = redis.call('GET', KEYS[2])
if (current or '0') ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SET', KEYS[2], tostring(tonumber(ARGV[1]) + 1))
return 1
`

/**
 * O mesmo documento JSON guardado numa chave do Redis, para hospedagens sem disco (ex.: Vercel).
 * Sem cache em memória: cada instância serverless sempre lê o estado atual, e gravações
 * concorrentes são resolvidas com nova tentativa.
 */
export function openRedisDb(redis: RedisLike, key: string, seed: () => Promise<DbData>): JsonDb {
  const revKey = `${key}:rev`

  async function load(): Promise<{ data: DbData; rev: string }> {
    let [json, rev] = await redis.mget([key, revKey])
    if (!json) {
      // Banco vazio: grava os dados iniciais uma única vez (se outra instância chegar antes,
      // o compare-and-set falha) e relê, para todos usarem os mesmos dados.
      await redis.eval(COMPARE_AND_SET, [key, revKey], ['0', JSON.stringify(await seed())])
      ;[json, rev] = await redis.mget([key, revKey])
      if (!json) throw new Error('Não foi possível inicializar o banco')
    }
    return { data: JSON.parse(json) as DbData, rev: rev ?? '0' }
  }

  return {
    read: async () => (await load()).data,
    update: async (fn) => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data, rev } = await load()
        const result = await fn(data)
        const saved = await redis.eval(COMPARE_AND_SET, [key, revKey], [rev, JSON.stringify(data)])
        if (Number(saved) === 1) return result
      }
      throw new Error('Banco ocupado; tente novamente')
    },
  }
}
