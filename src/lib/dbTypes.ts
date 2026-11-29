import type { PatientRecord } from '../types.ts'

/** Versão do formato do db.json. */
export const DB_VERSION = 3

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

/** O documento inteiro: é o conteúdo de public/db.json e também o que fica no navegador. */
export interface DbData {
  version: typeof DB_VERSION
  /** Momento em que o arquivo foi gerado/exportado; identifica a versão do db.json publicado. */
  revision: string
  /** Dados de demonstração: as datas são deslocadas para parecerem recentes ao carregar. */
  demo: boolean
  surgeons: StoredSurgeon[]
  patients: StoredPatient[]
  /** Ids de pacientes excluídos: impedem que um db.json antigo ressuscite o cadastro ao mesclar. */
  deleted: string[]
}

export const emptyDb = (): DbData => ({
  version: DB_VERSION,
  revision: new Date().toISOString(),
  demo: false,
  surgeons: [],
  patients: [],
  deleted: [],
})
