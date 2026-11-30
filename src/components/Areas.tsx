import { Camera, ClipboardCheck, Database, HeartPulse, Home, Loader2, Phone, Pill, UserPlus, Users } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { getDoseStatus } from '../lib/medication'
import { isSameDay, useNow } from '../lib/time'
import { useAuth } from '../store/AuthStore'
import { PatientDataProvider, usePatientStore } from '../store/PatientStore'
import { SurgeonDataProvider, useSurgeonStore } from '../store/SurgeonStore'
import type { Role } from '../types'
import { api } from '../lib/api'
import { takePendingReceive } from '../lib/pendingReceive'
import { toE164 } from '../lib/whatsapp'
import DataDialog from './DataDialog'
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
    { to: '/cuidados', label: 'Cuidados', icon: HeartPulse },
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
      headerExtra={
        patient && (
          <a
            href={`tel:${toE164(patient.dentistPhone)}`}
            aria-label="Ligar para a clínica"
            title="Ligar para a clínica"
            className="rounded-lg bg-rose-600 p-2 text-white"
          >
            <Phone className="size-4" />
          </a>
        )
      }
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
  const { surgeon, status, error, reload } = useSurgeonStore()
  const { notify } = useAuth()
  const navigate = useNavigate()
  const [dataOpen, setDataOpen] = useState(false)

  // Link de check-in aberto antes do login: é recebido agora.
  useEffect(() => {
    const token = takePendingReceive()
    if (!token) return
    api.share.receive(token).then(
      (result) => {
        void reload()
        notify(result.kind === 'checkin' ? `Check-in de ${result.name} recebido.` : 'Link recebido.')
        if (result.kind === 'checkin') navigate(`/dentista/paciente/${result.patientId}`)
      },
      (err: Error) => notify(err.message),
    )
    // só ao abrir a área do cirurgião
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const nav: NavItem[] = [
    { to: '/dentista', label: 'Pacientes', icon: Users, end: true },
    { to: '/dentista/novo', label: 'Novo paciente', icon: UserPlus },
  ]

  return (
    <>
      <Layout
        area="Cirurgião"
        userName={surgeon.name}
        nav={nav}
        data={{ status, error, reload }}
        onOpenData={() => setDataOpen(true)}
        sidebarExtra={
          <button onClick={() => setDataOpen(true)} className={sidebarButton}>
            <Database className="size-4" />
            Cópia de segurança
          </button>
        }
      />
      {dataOpen && <DataDialog onClose={() => setDataOpen(false)} />}
    </>
  )
}
