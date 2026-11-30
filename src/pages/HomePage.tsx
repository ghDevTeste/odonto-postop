import {
  CalendarCheck,
  Camera,
  ChevronRight,
  ClipboardCheck,
  HeartPulse,
  Lightbulb,
  MessageCircle,
  Phone,
  Pill,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router'
import { useLayoutContext } from '../components/Layout'
import { careTipsForDay } from '../data/protocols'
import MedicationCard from '../components/MedicationCard'
import { Card, TriageBadge } from '../components/ui'
import { buttonStyles, cn } from '../lib/styles'
import { getDoseStatus, statusPriority } from '../lib/medication'
import { formatDayTime, isSameDay, recoveryDay } from '../lib/time'
import { formatPhone, toE164, whatsappLink } from '../lib/whatsapp'
import { api } from '../lib/api'
import { useShareLink } from '../lib/useShareLink'
import { usePatient } from '../store/PatientStore'

const TILE_TONE = {
  teal: 'border-teal-200 bg-teal-50 text-teal-900 hover:border-teal-500 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-100',
  violet: 'border-violet-200 bg-violet-50 text-violet-900 hover:border-violet-500 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100',
  amber: 'border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-500 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100',
  cyan: 'border-cyan-200 bg-cyan-50 text-cyan-900 hover:border-cyan-500 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-100',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:border-emerald-500 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100',
  rose: 'border-rose-300 bg-rose-50 text-rose-900 hover:border-rose-500 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100',
} as const

interface TileProps {
  title: string
  hint: string
  icon: LucideIcon
  tone: keyof typeof TILE_TONE
  /** Chama atenção (ex.: check-in pendente). */
  alert?: boolean
}

/** Atalho grande, fácil de tocar: abre uma tela do app (to) ou um link externo (href). */
function Tile({ to, href, title, hint, icon: Icon, tone, alert }: TileProps & { to?: string; href?: string }) {
  const className = cn(
    'relative flex min-h-28 flex-col justify-between gap-2 rounded-2xl border-2 p-4 transition active:scale-[0.98]',
    TILE_TONE[tone],
  )
  const content = (
    <>
      {alert && <span className="absolute top-3 right-3 size-3 animate-pulse rounded-full bg-rose-500" aria-label="Precisa de atenção" />}
      <Icon className="size-7" aria-hidden />
      <span>
        <span className="block text-base leading-tight font-extrabold">{title}</span>
        <span className="block text-xs opacity-80">{hint}</span>
      </span>
    </>
  )
  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <a href={href} target={href?.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className={className}>
      {content}
    </a>
  )
}

export default function HomePage() {
  const patient = usePatient()
  const { meds, careTips, expectedRecoveryDays, returnVisit } = patient.routine
  const { checkIns } = patient
  const { now } = useLayoutContext()

  const day = recoveryDay(patient.surgeryDate, now)
  const progress = Math.min(100, Math.round((day / expectedRecoveryDays) * 100))
  const todayCheckIn = checkIns.find((c) => isSameDay(c.createdAt, now))
  const nextMed = meds
    .map((m) => ({ m, s: getDoseStatus(m, now) }))
    .filter(({ s }) => s.kind !== 'concluido')
    .sort((a, b) => statusPriority(a.s) - statusPriority(b.s))[0]?.m

  const tips = careTipsForDay(careTips, day)
  const firstName = patient.name.split(' ')[0]
  const medsDue = meds.some((m) => ['atrasada', 'agora'].includes(getDoseStatus(m, now).kind))
  // O link leva ao dentista os check-ins e as doses registrados até agora.
  const progressLink = useShareLink(() => api.share.progressLink(), [checkIns.length, meds.length])
  const whatsMsg =
    `Olá, ${patient.dentistName}. Sou ${patient.name} e tenho uma dúvida sobre meu pós-operatório.` +
    (progressLink ? `\n\nMeu acompanhamento: ${progressLink}` : '')

  return (
    <div className="grid animate-fade-in gap-4 md:grid-cols-2">
      <p className="text-sm text-slate-500 md:col-span-2 dark:text-slate-400">
        Olá, <strong className="text-slate-800 dark:text-slate-100">{firstName}</strong> 👋 Como você está hoje?
      </p>

      {/* Tudo em um só lugar */}
      <nav aria-label="Atalhos" className="grid grid-cols-2 gap-3 md:col-span-2 md:grid-cols-3">
        <Tile to="/checkin" icon={ClipboardCheck} tone="teal" title="Como estou hoje" hint="Check-in de sintomas" alert={!todayCheckIn} />
        <Tile to="/remedios" icon={Pill} tone="violet" title="Meus remédios" hint="Horários e lembretes" alert={medsDue} />
        <Tile to="/cuidados" icon={HeartPulse} tone="amber" title="Cuidados" hint="O que fazer em cada fase" />
        <Tile to="/fotos" icon={Camera} tone="cyan" title="Fotos" hint="Registre a cicatrização" />
        <Tile href={whatsappLink(patient.dentistPhone, whatsMsg)} icon={MessageCircle} tone="emerald" title="Falar com o dentista" hint="Abre o WhatsApp" />
        <Tile href={`tel:${toE164(patient.dentistPhone)}`} icon={Phone} tone="rose" title="Ligar para a clínica" hint={formatPhone(patient.dentistPhone)} />
      </nav>

      {/* Dia de recuperação */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-600 via-teal-700 to-cyan-700 p-6 text-white shadow-lg shadow-teal-600/20 md:col-span-2">
        <div className="pointer-events-none absolute -top-8 -right-8 size-40 rounded-full bg-white/10 blur-2xl" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="mb-2 inline-block rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold tracking-wider uppercase">
              Pós-operatório ativo
            </span>
            <h2 className="text-2xl font-black tracking-tight md:text-3xl">Dia {day} de recuperação</h2>
            <p className="mt-1 text-sm text-teal-100">{patient.procedure}</p>
            <p className="text-xs text-teal-200">Cirurgião: {patient.dentistName}</p>
            {returnVisit && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2 py-1 text-xs font-semibold">
                <CalendarCheck className="size-3.5" />
                Retorno: {new Date(`${returnVisit}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}
              </p>
            )}
          </div>
          <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-white/20 bg-white/15 font-black">
            <span className="text-[10px] uppercase opacity-80">Dia</span>
            <span className="text-2xl leading-none">{String(day).padStart(2, '0')}</span>
          </div>
        </div>
        <div className="mt-5 space-y-1.5 border-t border-white/15 pt-4">
          <div className="flex justify-between text-xs font-semibold text-teal-100">
            <span>Período de recuperação esperado ({expectedRecoveryDays} dias)</span>
            <span>{progress}%</span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-black/20"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-emerald-300 transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </section>

      {/* Check-in do dia */}
      {todayCheckIn ? (
        <Card className="flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
              <ClipboardCheck className="size-4 text-teal-600" />
              Check-in de hoje
            </span>
            <TriageBadge level={todayCheckIn.triage.level} />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Enviado {formatDayTime(todayCheckIn.createdAt, now).toLowerCase()} · dor {todayCheckIn.form.painLevel}/10.
            Se algo mudar, faça um novo check-in.
          </p>
          <Link to="/checkin" className={cn(buttonStyles.secondary, 'self-start')}>
            Novo check-in
          </Link>
        </Card>
      ) : (
        <section className="flex flex-col justify-between gap-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 p-4 text-white shadow-md">
          <div>
            <span className="inline-block rounded-full bg-black/20 px-2 py-0.5 text-[11px] font-extrabold tracking-wider uppercase">
              Pendente hoje
            </span>
            <h3 className="mt-1 font-extrabold">Check-in de sintomas do dia</h3>
            <p className="text-sm opacity-90">Leva 1 minuto: avalie dor, inchaço e dormência.</p>
          </div>
          <Link
            to="/checkin"
            className="inline-flex items-center gap-1 self-start rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-amber-900 shadow-md transition hover:bg-amber-50 active:scale-95"
          >
            Fazer agora
            <ChevronRight className="size-4" />
          </Link>
        </section>
      )}

      {/* Próximo remédio */}
      {nextMed ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">Próxima medicação</h3>
            <Link to="/remedios" className="text-xs font-bold text-teal-600 hover:underline dark:text-teal-400">
              Ver todas
            </Link>
          </div>
          <MedicationCard med={nextMed} now={now} />
        </div>
      ) : (
        <Card>
          <p className="text-sm text-slate-500">Todos os tratamentos foram concluídos. 🎉</p>
        </Card>
      )}

      {/* Orientações do dia (definidas pelo cirurgião na rotina do paciente) */}
      {tips.length > 0 && (
      <Card className="space-y-3">
        <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
          <Lightbulb className="size-4 text-amber-500" />
          Cuidados para hoje
        </h3>
        <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
          {tips.map((tip) => (
            <li key={tip.id} className="flex gap-2">
              <span className="font-bold text-teal-500">•</span>
              {tip.text}
            </li>
          ))}
        </ul>
      </Card>
      )}

      {/* Emergência */}
      <section className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 md:col-span-2 dark:border-rose-900/50 dark:bg-rose-950/30">
        <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
          <ShieldAlert className="size-5 shrink-0" />
          <span className="text-xs font-extrabold tracking-wider uppercase">Emergência odontológica 24h</span>
        </div>
        <p className="text-sm text-rose-800 dark:text-rose-300">
          Em caso de sangramento que não para com compressão, falta de ar, inchaço que dificulta engolir ou dor
          extrema mesmo com a medicação, ligue imediatamente.
        </p>
        <a href={`tel:${toE164(patient.dentistPhone)}`} className={cn(buttonStyles.danger, 'w-full md:w-auto')}>
          <Phone className="size-4" />
          Ligar para {patient.dentistName} · {formatPhone(patient.dentistPhone)}
        </a>
      </section>
    </div>
  )
}
