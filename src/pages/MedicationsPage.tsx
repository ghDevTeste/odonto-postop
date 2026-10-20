import { Bell, BellOff, BellRing } from 'lucide-react'
import { useLayoutContext } from '../components/Layout'
import MedicationCard from '../components/MedicationCard'
import { PageHeader } from '../components/ui'
import { buttonStyles, cn } from '../lib/styles'
import { getDoseStatus, statusPriority } from '../lib/medication'
import { usePatient } from '../store/PatientStore'

export default function MedicationsPage() {
  const { meds } = usePatient().routine
  const { now, reminders } = useLayoutContext()

  const sorted = [...meds].sort(
    (a, b) => statusPriority(getDoseStatus(a, now)) - statusPriority(getDoseStatus(b, now)),
  )

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Medicações"
        subtitle="Siga os horários para garantir uma boa cicatrização"
        action={<ReminderButton {...reminders} />}
      />
      <div className="grid gap-3 lg:grid-cols-2">
        {sorted.map((med) => (
          <MedicationCard key={med.id} med={med} now={now} />
        ))}
      </div>
      <p className="text-xs text-slate-400">
        Nunca altere doses ou interrompa o antibiótico por conta própria. Em caso de reação alérgica (coceira,
        manchas na pele, falta de ar), suspenda e procure atendimento imediatamente.
      </p>
    </div>
  )
}

function ReminderButton({ permission, request }: ReturnType<typeof useLayoutContext>['reminders']) {
  if (permission === 'unsupported') return null
  if (permission === 'granted')
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-2 text-sm font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
        <BellRing className="size-4" />
        Lembretes ativos
      </span>
    )
  if (permission === 'denied')
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-slate-500" title="Libere as notificações nas configurações do navegador">
        <BellOff className="size-4" />
        Notificações bloqueadas
      </span>
    )
  return (
    <button onClick={request} className={cn(buttonStyles.secondary)}>
      <Bell className="size-4" />
      Ativar lembretes
    </button>
  )
}
