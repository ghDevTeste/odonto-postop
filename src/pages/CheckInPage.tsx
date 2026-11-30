import {
  Activity,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  MessageCircle,
  Phone,
  Pill,
  Send,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useLayoutContext } from '../components/Layout'
import { Card, PageHeader, TriageBadge } from '../components/ui'
import { buttonStyles, cn } from '../lib/styles'
import { EMPTY_CHECKIN } from '../data/defaults'
import {
  BLEEDING_LABEL,
  EVOLUTION_LABEL,
  PAIN_TYPES,
  PAIN_TYPE_LABEL,
  PARESTHESIA_LABEL,
  SWELLING_LABEL,
  TRIAGE_STYLE,
} from '../lib/labels'
import { formatDayTime, recoveryDay } from '../lib/time'
import { useShareLink } from '../lib/useShareLink'
import { toE164, whatsappLink } from '../lib/whatsapp'
import { ApiError, api } from '../lib/api'
import { usePatient, usePatientStore } from '../store/PatientStore'
import type { Bleeding, CheckInForm, CheckInRecord, PainEvolution, ParesthesiaSite, PatientRecord, Swelling } from '../types'

const STEPS: { title: string; icon: LucideIcon }[] = [
  { title: 'Dor', icon: HeartPulse },
  { title: 'Evolução e inchaço', icon: Activity },
  { title: 'Dormência e sintomas', icon: Zap },
  { title: 'Medicação e envio', icon: Pill },
]

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((i) => i !== item) : [...list, item]
}

function painColor(level: number) {
  if (level >= 7) return 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
  if (level >= 4) return 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
  return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
}

function painFace(level: number) {
  return level === 0 ? '😃' : level <= 3 ? '🙂' : level <= 6 ? '😐' : level <= 8 ? '😣' : '😫'
}

export default function CheckInPage() {
  const { addCheckIn } = usePatientStore()
  const patient = usePatient()
  const { checkIns } = patient
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const { now } = useLayoutContext()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<CheckInForm>(EMPTY_CHECKIN)
  const [result, setResult] = useState<CheckInRecord | null>(null)

  const set = <K extends keyof CheckInForm>(key: K, value: CheckInForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }))

  const submit = async () => {
    setSending(true)
    setSendError(null)
    try {
      setResult(await addCheckIn(form))
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setSendError(err instanceof ApiError ? err.message : 'Não foi possível enviar o check-in.')
    } finally {
      setSending(false)
    }
  }

  const restart = () => {
    setResult(null)
    setForm(EMPTY_CHECKIN)
    setStep(0)
  }

  if (result) return <TriageResultView record={result} patient={patient} onRestart={restart} />

  const StepIcon = STEPS[step].icon

  return (
    <div className="mx-auto max-w-2xl animate-fade-in space-y-5">
      <PageHeader title="Check-in de sintomas" subtitle="Suas respostas são avaliadas aqui e ficam salvas neste aparelho. Depois você envia o relatório à clínica pelo WhatsApp." />

      {/* Progresso */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs font-bold text-slate-500">
          <span>
            Passo {step + 1} de {STEPS.length}
          </span>
          <span>{STEPS[step].title}</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {STEPS.map((s, i) => (
            <div
              key={s.title}
              className={cn(
                'h-1.5 rounded-full transition-colors',
                i <= step ? 'bg-teal-500' : 'bg-slate-200 dark:bg-slate-800',
              )}
            />
          ))}
        </div>
      </div>

      <Card key={step} className="animate-fade-in space-y-5">
        <h2 className="flex items-center gap-2 font-extrabold text-slate-900 dark:text-white">
          <StepIcon className="size-5 text-teal-600" />
          {step + 1}. {STEPS[step].title}
        </h2>

        {step === 0 && (
          <>
            <Field label="Intensidade da dor agora (0 = nenhuma, 10 = pior possível)">
              <div className="mb-3 flex items-center gap-3">
                <span className="text-3xl">{painFace(form.painLevel)}</span>
                <span className={cn('rounded-full px-3 py-1 text-sm font-black', painColor(form.painLevel))}>
                  {form.painLevel} / 10
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11" role="radiogroup" aria-label="Nível de dor">
                {Array.from({ length: 11 }, (_, n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={form.painLevel === n}
                    onClick={() => set('painLevel', n)}
                    className={cn(
                      'rounded-xl py-2.5 text-sm font-black transition',
                      form.painLevel === n
                        ? 'scale-105 bg-teal-600 text-white shadow-md ring-2 ring-teal-400'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700',
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Como é a dor? (marque quantas quiser)">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PAIN_TYPES.map((t) => (
                  <ToggleChip
                    key={t.id}
                    active={form.painTypes.includes(t.id)}
                    onClick={() => set('painTypes', toggle(form.painTypes, t.id))}
                  >
                    <span>{t.icon}</span>
                    {t.label}
                  </ToggleChip>
                ))}
              </div>
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <Field label="Comparando com as primeiras 24 horas, a dor:">
              <div className="grid grid-cols-3 gap-2">
                {(['melhorou', 'estavel', 'piorou'] as PainEvolution[]).map((id) => (
                  <ToggleChip key={id} active={form.evolution24h === id} onClick={() => set('evolution24h', id)}>
                    {{ melhorou: '🟢', estavel: '🟡', piorou: '🔴' }[id]} {EVOLUTION_LABEL[id]}
                  </ToggleChip>
                ))}
              </div>
            </Field>

            <Field label="Inchaço (edema)">
              <div className="grid gap-2">
                {(Object.keys(SWELLING_LABEL) as Swelling[]).map((id) => (
                  <ToggleChip
                    key={id}
                    active={form.swelling === id}
                    onClick={() => set('swelling', id)}
                    warn={id === 'aumentando'}
                  >
                    {SWELLING_LABEL[id]}
                  </ToggleChip>
                ))}
              </div>
            </Field>

            <Field label="Sangramento">
              <div className="grid gap-2">
                {(Object.keys(BLEEDING_LABEL) as Bleeding[]).map((id) => (
                  <ToggleChip
                    key={id}
                    active={form.bleeding === id}
                    onClick={() => set('bleeding', id)}
                    warn={id === 'ativo'}
                  >
                    {id === 'ativo' ? 'Sangramento ativo / boca enchendo de sangue' : BLEEDING_LABEL[id]}
                  </ToggleChip>
                ))}
              </div>
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/40">
              <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Sente dormência ou formigamento que não passou desde a anestesia?
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Toque o queixo, o lábio e a língua com a ponta dos dedos e marque onde a sensação está diferente.
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {(Object.keys(PARESTHESIA_LABEL) as ParesthesiaSite[]).map((id) => (
                  <ToggleChip
                    key={id}
                    active={form.paresthesia.includes(id)}
                    onClick={() => set('paresthesia', toggle(form.paresthesia, id))}
                    warn
                  >
                    {{ labio: '👄', lingua: '👅', queixo: '🧔' }[id]} {PARESTHESIA_LABEL[id]}
                  </ToggleChip>
                ))}
              </div>
            </div>

            <Field label="Outros sintomas">
              <div className="space-y-2">
                <Checkbox checked={form.fever} onChange={(v) => set('fever', v)}>
                  🌡️ Febre (temperatura acima de 37,8 °C)
                </Checkbox>
                <Checkbox checked={form.trismus} onChange={(v) => set('trismus', v)}>
                  🤐 Dificuldade para abrir a boca (trismo)
                </Checkbox>
                <Checkbox checked={form.difficultySwallowing} onChange={(v) => set('difficultySwallowing', v)}>
                  😣 Dificuldade para engolir a saliva
                </Checkbox>
              </div>
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <Field label="Tomou os remédios nos horários certos?">
              <div className="grid grid-cols-2 gap-2">
                <ToggleChip active={form.medsTakenOnTime} onClick={() => set('medsTakenOnTime', true)}>
                  ✓ Sim, certinho
                </ToggleChip>
                <ToggleChip active={!form.medsTakenOnTime} onClick={() => set('medsTakenOnTime', false)} warn>
                  ⚠️ Atrasei / esqueci
                </ToggleChip>
              </div>
            </Field>

            <Field label="Observações para o dentista (opcional)">
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => set('notes', e.target.value)}
                placeholder="Ex.: sinto um leve incômodo ao tentar mastigar…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
              />
            </Field>
          </>
        )}
      </Card>

      <div className="flex items-center justify-between gap-3">
        {step > 0 ? (
          <button onClick={() => setStep(step - 1)} className={buttonStyles.secondary}>
            <ChevronLeft className="size-4" />
            Voltar
          </button>
        ) : (
          <span />
        )}
        {step < STEPS.length - 1 ? (
          <button onClick={() => setStep(step + 1)} className={buttonStyles.primary}>
            Próximo
            <ChevronRight className="size-4" />
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={sending}
            className={cn(buttonStyles.primary, 'bg-gradient-to-r from-teal-600 to-cyan-600 px-6')}
          >
            <Send className="size-4" />
            {sending ? 'Enviando…' : 'Finalizar e enviar'}
          </button>
        )}
      </div>

      {sendError && <p className="text-right text-sm font-semibold text-rose-600">{sendError}</p>}

      {checkIns.length > 0 && (
        <section className="space-y-2 pt-4">
          <h2 className="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">Check-ins anteriores</h2>
          <Card flush className="divide-y divide-slate-100 dark:divide-slate-800">
            {checkIns.slice(0, 7).map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">{formatDayTime(c.createdAt, now)}</p>
                  <p className="text-xs text-slate-500">
                    Dor {c.form.painLevel}/10 · {EVOLUTION_LABEL[c.form.evolution24h].toLowerCase()}
                  </p>
                </div>
                <TriageBadge level={c.triage.level} />
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-bold text-slate-600 dark:text-slate-300">{label}</legend>
      {children}
    </fieldset>
  )
}

function ToggleChip({
  active,
  warn,
  onClick,
  children,
}: {
  active: boolean
  warn?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'flex items-center justify-center gap-2 rounded-xl border p-3 text-left text-sm font-semibold transition sm:justify-start',
        active
          ? warn
            ? 'border-amber-500 bg-amber-500 text-white shadow-sm'
            : 'border-teal-500 bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300',
      )}
    >
      {children}
    </button>
  )
}

function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (value: boolean) => void
  children: ReactNode
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-sm font-semibold transition',
        checked
          ? 'border-amber-400 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/40'
          : 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/40',
      )}
    >
      <span>{children}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-teal-600"
      />
    </label>
  )
}

function buildReport(record: CheckInRecord, patient: PatientRecord, link: string | null): string {
  const { form, triage } = record
  const day = recoveryDay(patient.surgeryDate, new Date(record.createdAt).getTime())
  const lines = [
    `*Check-in pós-operatório — ${patient.name}*`,
    `${patient.procedure} · dia ${day}`,
    `Triagem: ${TRIAGE_STYLE[triage.level].emoji} ${triage.level}`,
    `Dor: ${form.painLevel}/10${form.painTypes.length ? ` (${form.painTypes.map((t) => PAIN_TYPE_LABEL[t]).join(', ')})` : ''}`,
    `Evolução: ${EVOLUTION_LABEL[form.evolution24h]} · Inchaço: ${SWELLING_LABEL[form.swelling]}`,
    `Sangramento: ${BLEEDING_LABEL[form.bleeding]}`,
  ]
  if (triage.flags.length) lines.push('', 'Sinais identificados:', ...triage.flags.map((f) => `• ${f.label}`))
  if (form.notes.trim()) lines.push('', `Observações: ${form.notes.trim()}`)
  if (link) lines.push('', `Toque para receber no app: ${link}`)
  return lines.join('\n')
}

function TriageResultView({
  record,
  patient,
  onRestart,
}: {
  record: CheckInRecord
  patient: PatientRecord
  onRestart: () => void
}) {
  const { level, flags } = record.triage
  const style = TRIAGE_STYLE[level]
  // Link que entrega este check-in (e as doses) ao app do cirurgião.
  const link = useShareLink(() => api.share.progressLink(), [record.id])

  const message = {
    VERMELHO:
      'Identificamos sintomas que precisam de avaliação prioritária. Entre em contato com o seu cirurgião agora.',
    AMARELO: 'Sua recuperação tem alguns pontos de atenção. Siga as medicações à risca e acompanhe os sintomas.',
    VERDE: 'Seus sintomas estão dentro do esperado para esta fase da recuperação. Continue assim!',
  }[level]

  const guidance =
    level === 'VERMELHO'
      ? [
          'Não faça bochechos fortes nem mexa na ferida cirúrgica.',
          'Se houver sangramento, morda uma gaze dobrada sobre o local por 30 minutos.',
          'Envie este relatório ao dentista pelo WhatsApp ou ligue para a clínica.',
        ]
      : [
          'Continue com a compressa no lado operado conforme a fase da recuperação.',
          'Mantenha alimentação macia e em temperatura fria ou morna.',
          'Faça um novo check-in se algum sintoma piorar.',
        ]

  return (
    <div className="mx-auto max-w-2xl animate-fade-in space-y-4">
      <section className={cn('space-y-3 rounded-3xl border p-6 text-center', style.panel)}>
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-white text-3xl shadow-md dark:bg-slate-900">
          {style.emoji}
        </div>
        <h1 className="text-xl font-black">{style.label}</h1>
        <p className="text-sm opacity-90">{message}</p>
      </section>

      {flags.length > 0 && (
        <Card className="space-y-2">
          <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">Sinais identificados</h2>
          <ul className="space-y-1.5 text-sm">
            {flags.map((f) => (
              <li key={f.label} className="flex items-start gap-2">
                <span
                  className={cn('mt-1.5 size-2 shrink-0 rounded-full', f.severity === 'alta' ? 'bg-rose-500' : 'bg-amber-500')}
                />
                {f.label}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="space-y-2">
        <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">Orientações</h2>
        <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
          {guidance.map((g) => (
            <li key={g} className="flex gap-2">
              <span className={cn('font-bold', level === 'VERMELHO' ? 'text-rose-500' : 'text-teal-500')}>•</span>
              {g}
            </li>
          ))}
        </ul>
      </Card>

      {level === 'VERMELHO' && (
        <a href={`tel:${toE164(patient.dentistPhone)}`} className={cn(buttonStyles.danger, 'w-full py-3')}>
          <Phone className="size-4" />
          Ligar para {patient.dentistName} agora
        </a>
      )}
      <p className="text-center text-xs text-slate-500 dark:text-slate-400">
        A clínica ainda <strong>não recebeu</strong> este resultado: toque em “Enviar relatório no WhatsApp”.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <a
          href={whatsappLink(patient.dentistPhone, buildReport(record, patient, link))}
          target="_blank"
          rel="noreferrer"
          className={buttonStyles.whatsapp}
        >
          <MessageCircle className="size-4" />
          Enviar relatório no WhatsApp
        </a>
        <Link to="/" className={buttonStyles.secondary}>
          Voltar ao início
        </Link>
      </div>
      <button onClick={onRestart} className="mx-auto block text-sm font-semibold text-teal-600 hover:underline">
        Fazer outro check-in
      </button>
    </div>
  )
}
