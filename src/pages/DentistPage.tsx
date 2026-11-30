import { AlertTriangle, ChevronRight, Inbox, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useLayoutContext } from '../components/Layout'
import ReceiveDialog from '../components/ReceiveDialog'
import { Card, PageHeader, TriageBadge } from '../components/ui'
import { EVOLUTION_LABEL, TRIAGE_STYLE } from '../lib/labels'
import { buttonStyles, cn } from '../lib/styles'
import { formatDayTime, isSameDay, recoveryDay } from '../lib/time'
import { SEVERITY_ORDER } from '../lib/triage'
import { useSurgeonStore } from '../store/SurgeonStore'
import type { PatientRecord, PatientStatus, TriageLevel } from '../types'

type Filter = TriageLevel | 'TODOS'

const LEVELS: TriageLevel[] = ['VERMELHO', 'AMARELO', 'VERDE']

const levelOf = (p: PatientRecord): TriageLevel => p.checkIns[0]?.triage.level ?? 'VERDE'

export default function DentistPage() {
  const { patients } = useSurgeonStore()
  const { now } = useLayoutContext()
  const [statusTab, setStatusTab] = useState<PatientStatus>('ativo')
  const [filter, setFilter] = useState<Filter>('TODOS')
  const [query, setQuery] = useState('')
  const [receiving, setReceiving] = useState(false)

  const inTab = useMemo(() => patients.filter((p) => p.status === statusTab), [patients, statusTab])

  const counts = useMemo(() => {
    const c: Record<TriageLevel, number> = { VERMELHO: 0, AMARELO: 0, VERDE: 0 }
    for (const p of inTab) c[levelOf(p)]++
    return c
  }, [inTab])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return inTab
      .filter((p) => filter === 'TODOS' || levelOf(p) === filter)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.procedure.toLowerCase().includes(q))
      .sort(
        (a, b) =>
          SEVERITY_ORDER[levelOf(a)] - SEVERITY_ORDER[levelOf(b)] ||
          (b.checkIns[0]?.createdAt ?? '').localeCompare(a.checkIns[0]?.createdAt ?? ''),
      )
  }, [inTab, filter, query])

  const dischargedCount = patients.filter((p) => p.status === 'alta').length

  return (
    <div className="animate-fade-in space-y-5">
      <PageHeader
        title="Portal do cirurgião"
        subtitle="Pacientes, rotinas pós-cirúrgicas e check-ins"
        action={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setReceiving(true)} className={buttonStyles.secondary}>
              <Inbox className="size-4" />
              Receber check-in
            </button>
            <Link to="/dentista/novo" className={buttonStyles.primary}>
              <Plus className="size-4" />
              Novo paciente
            </Link>
          </div>
        }
      />
      {receiving && <ReceiveDialog onClose={() => setReceiving(false)} />}

      <div className="flex gap-1 rounded-xl bg-slate-200/60 p-1 text-sm font-bold dark:bg-slate-800/60" role="tablist">
        {(
          [
            ['ativo', `Em acompanhamento (${patients.length - dischargedCount})`],
            ['alta', `Alta (${dischargedCount})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={statusTab === id}
            onClick={() => {
              setStatusTab(id)
              setFilter('TODOS')
            }}
            className={cn(
              'flex-1 rounded-lg px-3 py-2 transition',
              statusTab === id ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-500',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {statusTab === 'ativo' && (
        <div className="grid grid-cols-3 gap-3">
          {LEVELS.map((level) => {
            const style = TRIAGE_STYLE[level]
            const active = filter === level
            return (
              <button
                key={level}
                onClick={() => setFilter(active ? 'TODOS' : level)}
                aria-pressed={active}
                className={cn(
                  'rounded-2xl border p-4 text-left transition',
                  active ? style.panel : 'border-slate-200/70 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900',
                )}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                  <span className={cn('size-2 rounded-full', style.dot)} />
                  {style.short}
                </span>
                <span className="mt-1 block text-3xl font-black text-slate-900 dark:text-white">{counts[level]}</span>
              </button>
            )
          })}
        </div>
      )}

      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar paciente ou procedimento"
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
        />
      </label>

      <div className="grid gap-3 lg:grid-cols-2">
        {visible.map((p) => {
          const last = p.checkIns[0]
          const checkedInToday = last && isSameDay(last.createdAt, now)
          return (
            <Link
              key={p.id}
              to={`/dentista/paciente/${p.id}`}
              className="group block space-y-3 rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm transition hover:border-teal-500 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="truncate font-extrabold text-slate-900 dark:text-white">{p.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {p.procedure} · dia {recoveryDay(p.surgeryDate, now)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {last ? <TriageBadge level={last.triage.level} /> : <span className="text-xs text-slate-400">Sem check-in</span>}
                  <ChevronRight className="size-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-teal-500" />
                </div>
              </div>
              {last && (
                <div className="space-y-1 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-950/50">
                  <div className="flex justify-between gap-2">
                    <span>
                      Dor <strong>{last.form.painLevel}/10</strong> · {EVOLUTION_LABEL[last.form.evolution24h].toLowerCase()}
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">{formatDayTime(last.createdAt, now)}</span>
                  </div>
                  {last.triage.flags
                    .filter((f) => f.severity === 'alta')
                    .map((f) => (
                      <p key={f.label} className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        {f.label}
                      </p>
                    ))}
                </div>
              )}
              {p.status === 'ativo' && !checkedInToday && (
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">Ainda não fez o check-in de hoje</p>
              )}
            </Link>
          )
        })}
        {visible.length === 0 && (
          <Card className="py-10 text-center text-sm text-slate-500 lg:col-span-2">
            {inTab.length === 0 && statusTab === 'ativo' ? (
              <>
                Nenhum paciente em acompanhamento.{' '}
                <Link to="/dentista/novo" className="font-bold text-teal-600">
                  Cadastrar o primeiro
                </Link>
              </>
            ) : (
              'Nenhum paciente encontrado.'
            )}
          </Card>
        )}
      </div>
    </div>
  )
}
