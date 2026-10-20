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
  /** Executa `fn` sobre os dados e grava o resultado no disco. */
  update: <T>(fn: (data: DbData) => T | Promise<T>) => Promise<T>
}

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
      // Formato antigo (sem contas): os dados eram só de demonstração, então são recriados.
      await rename(path, `${path}.v${stored.version ?? 1}.bak`)
      console.warn(`db.json em formato antigo; backup salvo e banco recriado com dados de demonstração.`)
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
