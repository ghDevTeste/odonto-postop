import {
  Archive,
  ArchiveRestore,
  CalendarCheck,
  ChevronLeft,
  Copy,
  KeyRound,
  MessageCircle,
  Pencil,
  Phone,
  Pill,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useLayoutContext } from '../components/Layout'
import { Card, Modal, TriageBadge } from '../components/ui'
import { careTipsForDay } from '../data/protocols'
import {
  BLEEDING_LABEL,
  EVOLUTION_LABEL,
  MED_COLOR,
  PAIN_TYPE_LABEL,
  PARESTHESIA_LABEL,
  SWELLING_LABEL,
  TRIAGE_STYLE,
} from '../lib/labels'
import { dosesToday, getDoseStatus } from '../lib/medication'
import { api } from '../lib/api'
import { accessMessage, formatDateOnly, toInput } from '../lib/patient'
import { useShareLink } from '../lib/useShareLink'
import { buttonStyles, cn } from '../lib/styles'
import { formatDayTime, recoveryDay } from '../lib/time'
import { maskCode } from '../lib/mask'
import { formatPhone, toE164, whatsappLink } from '../lib/whatsapp'
import { useAuth } from '../store/AuthStore'
import { useSurgeonStore } from '../store/SurgeonStore'
import type { PatientRecord } from '../types'

export default function PatientDetailPage() {
  const { id } = useParams()
  const { patients, updatePatient, deletePatient, newAccessCode } = useSurgeonStore()
  const { notify } = useAuth()
  const { now } = useLayoutContext()
  const navigate = useNavigate()
  const location = useLocation()
  const patient = patients.find((p) => p.id === id)
  // Recém-cadastrado: o formulário envia o código gerado pelo servidor.
  const [accessCode, setAccessCode] = useState<string | null>(
    (location.state as { accessCode?: string } | null)?.accessCode ?? null,
  )

  // Tira o código do histórico de navegação, para ele não reaparecer ao voltar.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location.state, location.pathname, navigate])

  // Link que entrega ao paciente a rotina mais recente (refeito quando o cadastro muda).
  const updateLink = useShareLink(() => api.share.patientLink(id ?? ''), [id, patient?.updatedAt])

  if (!patient)
    return (
      <Card className="mx-auto max-w-md text-center text-sm text-slate-500">
        Paciente não encontrado. <Link to="/dentista" className="font-bold text-teal-600">Voltar ao portal</Link>
      </Card>
    )

  const last = patient.checkIns[0]
  const day = recoveryDay(patient.surgeryDate, now)
  const { meds, careTips, expectedRecoveryDays, returnVisit } = patient.routine
  const tipsToday = careTipsForDay(careTips, day)

  const generateCode = async () => {
    const ok = confirm(
      'Gerar um novo código de acesso? O código atual deixa de funcionar e o paciente precisará entrar de novo com o novo código.',
    )
    if (!ok) return
    try {
      setAccessCode(await newAccessCode(patient.id))
    } catch (err) {
      notify((err as Error).message)
    }
  }

  const toggleStatus = async () => {
    const status = patient.status === 'ativo' ? 'alta' : 'ativo'
    try {
      await updatePatient(patient.id, { ...toInput(patient), status })
      notify(status === 'alta' ? 'Paciente recebeu alta' : 'Acompanhamento reativado')
    } catch (err) {
      notify((err as Error).message)
    }
  }

  const remove = async () => {
    if (!confirm(`Excluir ${patient.name} e todo o histórico? Esta ação não pode ser desfeita.`)) return
    try {
      await deletePatient(patient.id)
      notify('Paciente excluído')
      navigate('/dentista')
    } catch (err) {
      notify((err as Error).message)
    }
  }


  return (
    <div className="animate-fade-in space-y-5">
      <Link to="/dentista" className="inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-teal-600">
        <ChevronLeft className="size-4" />
        Pacientes
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-black tracking-tight text-slate-900 md:text-2xl dark:text-white">{patient.name}</h1>
            {patient.status === 'alta' ? (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Alta</span>
            ) : (
              last && <TriageBadge level={last.triage.level} />
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {patient.procedure} · dia {day} de {expectedRecoveryDays} · {formatPhone(patient.phone)}
          </p>
        </div>
        <Link to={`/dentista/paciente/${patient.id}/editar`} className={buttonStyles.primary}>
          <Pencil className="size-4" />
          Editar rotina
        </Link>
      </header>

      <div className="flex flex-wrap gap-2">
        <button onClick={generateCode} className={buttonStyles.secondary}>
          <KeyRound className="size-4" />
          Novo código de acesso
        </button>
        {updateLink && (
          <a
            href={whatsappLink(
              patient.phone,
              `Olá, ${patient.name.split(' ')[0]}! Atualizei a sua rotina pós-operatória. Toque para atualizar o seu app: ${updateLink}`,
            )}
            target="_blank"
            rel="noreferrer"
            className={buttonStyles.secondary}
          >
            <RefreshCw className="size-4" />
            Enviar atualização
          </a>
        )}
        <a href={whatsappLink(patient.phone)} target="_blank" rel="noreferrer" className={buttonStyles.whatsapp}>
          <MessageCircle className="size-4" />
          WhatsApp
        </a>
        <a href={`tel:${toE164(patient.phone)}`} className={buttonStyles.secondary}>
          <Phone className="size-4" />
          Ligar
        </a>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Último check-in */}
        <Card className="space-y-4">
          <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">Último check-in</h2>
          {last ? (
            <>
              <div className={cn('rounded-2xl border p-4', TRIAGE_STYLE[last.triage.level].panel)}>
                <p className="font-black">
                  {TRIAGE_STYLE[last.triage.level].emoji} {TRIAGE_STYLE[last.triage.level].label}
                </p>
                <p className="text-xs opacity-80">
                  {formatDayTime(last.createdAt, now)} · pontuação {last.triage.score}
                </p>
                {last.triage.flags.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-sm">
                    {last.triage.flags.map((f) => (
                      <li key={f.label}>• {f.label}</li>
                    ))}
                  </ul>
                )}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <Row label="Dor">
                  {last.form.painLevel}/10
                  {last.form.painTypes.length > 0 && ` — ${last.form.painTypes.map((t) => PAIN_TYPE_LABEL[t]).join(', ')}`}
                </Row>
                <Row label="Evolução">{EVOLUTION_LABEL[last.form.evolution24h]}</Row>
                <Row label="Inchaço">{SWELLING_LABEL[last.form.swelling]}</Row>
                <Row label="Sangramento">{BLEEDING_LABEL[last.form.bleeding]}</Row>
                <Row label="Parestesia">
                  {last.form.paresthesia.length ? last.form.paresthesia.map((s) => PARESTHESIA_LABEL[s]).join(', ') : 'Não'}
                </Row>
                <Row label="Medicação">{last.form.medsTakenOnTime ? 'Em dia' : 'Atrasada / esquecida'}</Row>
                {last.form.notes && <Row label="Observações">“{last.form.notes}”</Row>}
              </dl>
            </>
          ) : (
            <p className="text-sm text-slate-500">Nenhum check-in enviado ainda.</p>
          )}
        </Card>

        {/* Rotina atual */}
        <Card className="space-y-4">
          <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">Rotina pós-cirúrgica</h2>
          {returnVisit && (
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CalendarCheck className="size-4 text-teal-600" />
              Retorno: {formatDateOnly(returnVisit)}
            </p>
          )}
          <ul className="space-y-2">
            {meds.map((m) => {
              const status = getDoseStatus(m, now)
              return (
                <li key={m.id} className="flex items-center gap-3 text-sm">
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg text-white', MED_COLOR[m.color])}>
                    <Pill className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.name}</span>
                    <span className="block text-xs text-slate-500">
                      {m.asNeeded ? 'se necessário' : `${m.intervalHours}/${m.intervalHours} h`} · {m.totalDays} dias ·{' '}
                      {dosesToday(m, now)} dose(s) hoje
                    </span>
                  </span>
                  {status.kind === 'atrasada' && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                      Atrasada
                    </span>
                  )}
                  {status.kind === 'concluido' && <span className="text-xs text-slate-400">Concluído</span>}
                </li>
              )
            })}
            {meds.length === 0 && <li className="text-sm text-slate-500">Sem medicações prescritas.</li>}
          </ul>
          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <p className="mb-1 text-xs font-bold text-slate-500">
              Orientações exibidas hoje (dia {day}) · {careTips.length} no total
            </p>
            <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
              {tipsToday.map((t) => (
                <li key={t.id}>• {t.text}</li>
              ))}
              {tipsToday.length === 0 && <li className="text-slate-400">Nenhuma orientação para hoje.</li>}
            </ul>
          </div>
          {patient.notes && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <strong>Anotação interna:</strong> {patient.notes}
            </p>
          )}
        </Card>
      </div>

      {patient.checkIns.length > 1 && (
        <section className="space-y-2">
          <h2 className="px-1 text-xs font-bold tracking-wider text-slate-500 uppercase">Histórico de check-ins</h2>
          <Card flush className="divide-y divide-slate-100 dark:divide-slate-800">
            {patient.checkIns.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  {formatDayTime(c.createdAt, now)} · dor {c.form.painLevel}/10 · {EVOLUTION_LABEL[c.form.evolution24h].toLowerCase()}
                </span>
                <TriageBadge level={c.triage.level} />
              </div>
            ))}
          </Card>
        </section>
      )}

      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <button onClick={toggleStatus} className={buttonStyles.secondary}>
          {patient.status === 'ativo' ? <Archive className="size-4" /> : <ArchiveRestore className="size-4" />}
          {patient.status === 'ativo' ? 'Dar alta' : 'Reativar acompanhamento'}
        </button>
        <button onClick={remove} className={cn(buttonStyles.secondary, 'text-rose-600 dark:text-rose-400')}>
          <Trash2 className="size-4" />
          Excluir paciente
        </button>
      </div>

      {accessCode && <AccessCodeModal patient={patient} code={accessCode} onClose={() => setAccessCode(null)} />}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-slate-800 dark:text-slate-100">{children}</dd>
    </>
  )
}

/** Exibe o código de acesso (só existe em claro neste momento) e ajuda a enviá-lo ao paciente. */
function AccessCodeModal({ patient, code, onClose }: { patient: PatientRecord; code: string; onClose: () => void }) {
  const { notify } = useAuth()
  const link = useShareLink(() => api.share.patientLink(patient.id), [patient.id, patient.updatedAt])
  const message = link ? accessMessage(patient.name, link, code) : ''

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      notify('Mensagem copiada')
    } catch {
      prompt('Copie a mensagem:', message)
    }
  }

  return (
    <Modal title="Acesso do paciente" subtitle={patient.name} onClose={onClose}>
      <div className="space-y-4 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          O paciente entra com o telefone <strong>{formatPhone(patient.phone)}</strong> e o código:
        </p>
        <p className="rounded-2xl bg-teal-50 py-4 font-mono text-4xl font-black tracking-[0.3em] text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
          {maskCode(code)}
        </p>
        <p className="rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          A mensagem leva um link que já entrega o cadastro ao app do paciente. Ele toca no link e digita o código.
        </p>
        <p className="text-xs text-slate-400">
          Por segurança o código não fica visível depois. Se ele se perder, gere um novo.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <a
            href={link ? whatsappLink(patient.phone, message) : undefined}
            aria-disabled={!link}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonStyles.whatsapp, !link && 'pointer-events-none opacity-60')}
          >
            <MessageCircle className="size-4" />
            Enviar por WhatsApp
          </a>
          <button onClick={copy} disabled={!link} className={buttonStyles.secondary}>
            <Copy className="size-4" />
            Copiar mensagem
          </button>
        </div>
      </div>
    </Modal>
  )
}
