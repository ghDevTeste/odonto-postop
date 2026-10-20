import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { api } from '../lib/api'
import { usePersistentState } from '../lib/usePersistentState'
import { useRemoteData } from '../lib/useRemoteData'
import type { CheckInForm, CheckInRecord, HealingPhoto, PatientRecord } from '../types'
import { useAuth } from './AuthStore'

/** Dados e ações da conta de paciente (sempre o próprio cadastro). */
interface PatientStore {
  status: 'loading' | 'ready' | 'error'
  error: string | null
  reload: () => Promise<void>
  patient: PatientRecord | null
  photos: HealingPhoto[]
  addPhoto: (dataUrl: string, notes: string) => void
  removePhoto: (id: string) => void
  takeMed: (medId: string) => Promise<void>
  undoLastDose: (medId: string) => Promise<void>
  addCheckIn: (form: CheckInForm) => Promise<CheckInRecord>
}

const PatientContext = createContext<PatientStore | null>(null)

export function PatientDataProvider({ patientId, children }: { patientId: string; children: ReactNode }) {
  const { notify } = useAuth()
  const { data: patient, setData, status, error, reload } = useRemoteData(api.me.patient)
  // Fotos ficam só no aparelho (são grandes demais para o banco JSON).
  const [photos, setPhotos] = usePersistentState<HealingPhoto[]>(`odontopostop:photos:${patientId}`, [])

  const store = useMemo<PatientStore>(() => {
    const withToast = async (task: () => Promise<void>) => {
      try {
        await task()
      } catch (err) {
        notify((err as Error).message)
      }
    }
    return {
      status,
      error,
      reload,
      patient,
      photos,
      addPhoto: (dataUrl, notes) =>
        setPhotos((prev) => [{ id: crypto.randomUUID(), createdAt: new Date().toISOString(), notes, dataUrl }, ...prev]),
      removePhoto: (id) => setPhotos((prev) => prev.filter((p) => p.id !== id)),
      takeMed: (medId) => withToast(async () => setData(await api.me.takeDose(medId))),
      undoLastDose: (medId) => withToast(async () => setData(await api.me.undoDose(medId))),
      addCheckIn: async (form) => {
        const { patient: updated, record } = await api.me.addCheckIn(form)
        setData(updated)
        return record
      },
    }
  }, [status, error, reload, patient, photos, setPhotos, setData, notify])

  return <PatientContext.Provider value={store}>{children}</PatientContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function usePatientStore(): PatientStore {
  const ctx = useContext(PatientContext)
  if (!ctx) throw new Error('usePatientStore deve ser usado dentro de <PatientDataProvider>')
  return ctx
}

/** Cadastro do paciente logado; o layout do paciente só renderiza as telas depois que ele carrega. */
// eslint-disable-next-line react/only-export-components
export function usePatient(): PatientRecord {
  const { patient } = usePatientStore()
  if (!patient) throw new Error('Cadastro do paciente ainda não carregado')
  return patient
}
