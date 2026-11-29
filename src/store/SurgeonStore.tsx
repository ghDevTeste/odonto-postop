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
  /** Salva o arquivo de dados neste aparelho (para publicar e como cópia de segurança). */
  exportDb: () => Promise<void>
  /** Compartilha o arquivo de dados (WhatsApp, e-mail…) pelo menu do aparelho. */
  shareDb: () => Promise<void>
  canShareDb: boolean
  /** Substitui o banco deste aparelho pelo conteúdo de um db.json. */
  importDb: (file: File) => Promise<void>
  /** Descarta as alterações deste aparelho e volta ao db.json publicado no site. */
  resetDb: () => Promise<void>
}

const SurgeonContext = createContext<SurgeonStore | null>(null)

function canShareFile(): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'db.json', { type: 'application/json' })] })
  } catch {
    return false
  }
}

function saveFile(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(link) // Safari/Firefox só baixam se o link estiver no documento
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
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
          notify('Arquivo salvo. Agora envie-o para quem cuida do site (passo 2).')
        } catch (err) {
          notify((err as Error).message)
        }
      },
      canShareDb: canShareFile(),
      shareDb: async () => {
        try {
          const file = new File([await api.data.exportJson()], 'db.json', { type: 'application/json' })
          await navigator.share({ files: [file], title: 'Dados do OdontoPost-Op' })
        } catch (err) {
          // Cancelar o compartilhamento não é um erro.
          if ((err as Error).name !== 'AbortError') notify('Não foi possível compartilhar. Use "Salvar arquivo de dados".')
        }
      },
      importDb: async (file) => {
        try {
          await api.data.importJson(await file.text())
          // As contas podem ter mudado: é preciso entrar de novo.
          clearSession()
          notify('Cópia recuperada. Entre novamente.')
        } catch (err) {
          notify((err as Error).message)
        }
      },
      resetDb: async () => {
        try {
          await api.data.reset()
          clearSession()
          notify('Alterações desfeitas. Entre novamente.')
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
