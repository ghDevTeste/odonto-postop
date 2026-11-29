import { Camera, ClipboardCheck, Download, Home, Loader2, Pill, RotateCcw, Upload, UserPlus, Users } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { getDoseStatus } from '../lib/medication'
import { isSameDay, useNow } from '../lib/time'
import { useAuth } from '../store/AuthStore'
import { PatientDataProvider, usePatientStore } from '../store/PatientStore'
import { SurgeonDataProvider, useSurgeonStore } from '../store/SurgeonStore'
import type { Role } from '../types'
import Layout, { Toast, sidebarButton, type NavItem } from './Layout'

// eslint-disable-next-line react/only-export-components
export const HOME_FOR: Record<Role, string> = { paciente: '/', cirurgiao: '/dentista' }

function FullScreenLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-slate-400">
      <Loader2 className="size-7 animate-spin" aria-label="Carregando" />
    </div>
  )
}

/** Libera a rota apenas para o tipo de conta indicado. */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { status, info } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullScreenLoader />
  if (!info) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  if (info.session.role !== role) return <Navigate to={HOME_FOR[info.session.role]} replace />
  return children
}

/** Telas de login/cadastro: quem já está logado vai direto para a sua área. */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, info, toast } = useAuth()
  if (status === 'loading') return <FullScreenLoader />
  if (info) return <Navigate to={HOME_FOR[info.session.role]} replace />
  return (
    <>
      {children}
      {toast && <Toast message={toast} />}
    </>
  )
}

// --- Paciente -------------------------------------------------------------------------------

export function PatientArea() {
  const { info } = useAuth()
  if (info?.session.role !== 'paciente') return null
  return (
    <PatientDataProvider patientId={info.session.patient.id}>
      <PatientShell fallbackName={info.session.patient.name} />
    </PatientDataProvider>
  )
}

function PatientShell({ fallbackName }: { fallbackName: string }) {
  const { patient, status, error, reload } = usePatientStore()
  const now = useNow()
  const meds = patient?.routine.meds ?? []

  const nav: NavItem[] = [
    { to: '/', label: 'Início', icon: Home, end: true },
    {
      to: '/checkin',
      label: 'Check-in',
      icon: ClipboardCheck,
      badge: patient?.status === 'ativo' && !patient.checkIns.some((c) => isSameDay(c.createdAt, now)),
    },
    { to: '/fotos', label: 'Fotos', icon: Camera },
    {
      to: '/remedios',
      label: 'Remédios',
      icon: Pill,
      badge: meds.some((m) => ['atrasada', 'agora'].includes(getDoseStatus(m, now).kind)),
    },
  ]

  return (
    <Layout
      area="Paciente"
      userName={patient?.name ?? fallbackName}
      nav={nav}
      meds={meds}
      data={{ status, error, reload }}
    />
  )
}

// --- Cirurgião ------------------------------------------------------------------------------

export function SurgeonArea() {
  const { info } = useAuth()
  if (info?.session.role !== 'cirurgiao') return null
  return (
    <SurgeonDataProvider surgeon={info.session.surgeon}>
      <SurgeonShell />
    </SurgeonDataProvider>
  )
}

function SurgeonShell() {
  const { surgeon, status, error, reload, exportDb, importDb, resetDb } = useSurgeonStore()
  const fileInput = useRef<HTMLInputElement>(null)

  const nav: NavItem[] = [
    { to: '/dentista', label: 'Pacientes', icon: Users, end: true },
    { to: '/dentista/novo', label: 'Novo paciente', icon: UserPlus },
  ]

  return (
    <Layout
      area="Cirurgião"
      userName={surgeon.name}
      nav={nav}
      data={{ status, error, reload }}
      sidebarExtra={
        <>
          <button onClick={() => void exportDb()} className={sidebarButton}>
            <Download className="size-4" />
            Exportar db.json
          </button>
          <button onClick={() => fileInput.current?.click()} className={sidebarButton}>
            <Upload className="size-4" />
            Importar db.json
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file && confirm('Importar este arquivo? Os dados deste aparelho serão substituídos.')) void importDb(file)
            }}
          />
          <button
            onClick={() =>
              confirm('Voltar ao db.json publicado no site? As alterações feitas neste aparelho serão descartadas.') &&
              void resetDb()
            }
            className={sidebarButton}
          >
            <RotateCcw className="size-4" />
            Restaurar do site
          </button>
        </>
      }
    />
  )
}
