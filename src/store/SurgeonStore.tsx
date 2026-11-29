import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { api, type NewPatientResult } from '../lib/api'
import { useRemoteData } from '../lib/useRemoteData'
import type { PatientInput, PatientRecord, SurgeonProfile } from '../types'
import { useAuth } from './AuthStore'

/** Dados e ações da conta de cirurgião (somente os próprios pacientes). */
interface SurgeonStore {
  surgeon: SurgeonProfile
  status: 'loading' | 'ready' | 'error'
  error: string | null
  reload: () => Promise<void>
  patients: PatientRecord[]
  createPatient: (input: PatientInput) => Promise<NewPatientResult>
  updatePatient: (id: string, input: PatientInput) => Promise<PatientRecord>
  deletePatient: (id: string) => Promise<void>
  newAccessCode: (id: string) => Promise<string>
  /** Baixa o banco atual como db.json (para publicar no repositório do site). */
  exportDb: () => Promise<void>
  /** Substitui o banco deste aparelho pelo conteúdo de um db.json. */
  importDb: (file: File) => Promise<void>
  /** Descarta as alterações deste aparelho e volta ao db.json publicado no site. */
  resetDb: () => Promise<void>
}

const SurgeonContext = createContext<SurgeonStore | null>(null)

function saveFile(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  URL.revokeObjectURL(url)
}

export function SurgeonDataProvider({ surgeon, children }: { surgeon: SurgeonProfile; children: ReactNode }) {
  const { notify, clearSession } = useAuth()
  const { data, setData, status, error, reload } = useRemoteData(api.surgeon.listPatients)

  const store = useMemo<SurgeonStore>(() => {
    const patients = data ?? []
    const replace = (updated: PatientRecord) => setData(patients.map((p) => (p.id === updated.id ? updated : p)))
    return {
      surgeon,
      status,
      error,
      reload,
      patients,
      createPatient: async (input) => {
        const result = await api.surgeon.createPatient(input)
        setData([result.patient, ...patients])
        return result
      },
      updatePatient: async (id, input) => {
        const updated = await api.surgeon.updatePatient(id, input)
        replace(updated)
        return updated
      },
      deletePatient: async (id) => {
        await api.surgeon.deletePatient(id)
        setData(patients.filter((p) => p.id !== id))
      },
      newAccessCode: async (id) => (await api.surgeon.newAccessCode(id)).accessCode,
      exportDb: async () => {
        try {
          saveFile('db.json', await api.data.exportJson())
          notify('db.json baixado. Substitua public/db.json no repositório para publicar.')
        } catch (err) {
          notify((err as Error).message)
        }
      },
      importDb: async (file) => {
        try {
          await api.data.importJson(await file.text())
          // As contas podem ter mudado: é preciso entrar de novo.
          clearSession()
          notify('Dados importados. Entre novamente.')
        } catch (err) {
          notify((err as Error).message)
        }
      },
      resetDb: async () => {
        try {
          await api.data.reset()
          clearSession()
          notify('Dados restaurados para o db.json do site. Entre novamente.')
        } catch (err) {
          notify((err as Error).message)
        }
      },
    }
  }, [surgeon, status, error, reload, data, setData, notify, clearSession])

  return <SurgeonContext.Provider value={store}>{children}</SurgeonContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useSurgeonStore(): SurgeonStore {
  const ctx = useContext(SurgeonContext)
  if (!ctx) throw new Error('useSurgeonStore deve ser usado dentro de <SurgeonDataProvider>')
  return ctx
}
