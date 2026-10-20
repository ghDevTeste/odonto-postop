import { CalendarDays, ListChecks, NotebookPen, Pill, Plus, Stethoscope, Trash2, UserRound, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { MED_PRESETS, medFromPreset } from '../data/protocols'
import { ApiError } from '../lib/api'
import { MED_COLOR } from '../lib/labels'
import { fromDateTimeInput, toDateTimeInput } from '../lib/patient'
import { buttonStyles, cn } from '../lib/styles'
import type { CareTip, MedColor, Medication, PatientInput } from '../types'
import { Card } from './ui'

/** Estilo base dos campos; largura e espaçamento ficam a cargo de cada uso. */
const field =
  'rounded-xl border border-slate-200 bg-white text-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950'
const input = cn(field, 'w-full px-3 py-2')
const INTERVALS = [4, 6, 8, 12, 24]

interface Props {
  initial: PatientInput
  isNew: boolean
  submitLabel: string
  onSubmit: (input: PatientInput) => Promise<void>
  onCancel: () => void
}

export default function PatientEditor({ initial, isNew, submitLabel, onSubmit, onCancel }: Props) {
  const [draft, setDraft] = useState<PatientInput>(initial)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  const set = <K extends keyof PatientInput>(key: K, value: PatientInput[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setRoutine = <K extends keyof PatientInput['routine']>(key: K, value: PatientInput['routine'][K]) =>
    setDraft((d) => ({ ...d, routine: { ...d.routine, [key]: value } }))

  const { meds, careTips } = draft.routine
  const updateMed = (id: string, patch: Partial<Medication>) =>
    setRoutine('meds', meds.map((m) => (m.id === id ? { ...m, ...patch } : m)))
  const updateTip = (id: string, patch: Partial<CareTip>) =>
    setRoutine('careTips', careTips.map((t) => (t.id === id ? { ...t, ...patch } : t)))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setErrors([])
    try {
      const sortedTips = [...careTips].sort((a, b) => a.fromDay - b.fromDay || a.toDay - b.toDay)
      await onSubmit({ ...draft, routine: { ...draft.routine, careTips: sortedTips } })
    } catch (err) {
      setErrors(err instanceof ApiError && err.details.length ? err.details : [(err as Error).message])
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {errors.length > 0 && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <p className="font-bold">Corrija os campos abaixo:</p>
          <ul className="mt-1 list-inside list-disc">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <Section icon={UserRound} title="Paciente">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo">
            <input className={input} value={draft.name} onChange={(e) => set('name', e.target.value)} required autoFocus={isNew} />
          </Field>
          <Field label="WhatsApp / telefone">
            <input
              className={input}
              type="tel"
              inputMode="tel"
              placeholder="(11) 98765-4321"
              value={draft.phone}
              onChange={(e) => set('phone', e.target.value)}
              required
            />
          </Field>
          <Field label="Procedimento">
            <input
              className={input}
              placeholder="Ex.: Extração de sisos (38 e 48)"
              value={draft.procedure}
              onChange={(e) => set('procedure', e.target.value)}
              required
            />
          </Field>
          <Field label="Data e hora da cirurgia">
            <input
              className={input}
              type="datetime-local"
              value={toDateTimeInput(draft.surgeryDate)}
              onChange={(e) => set('surgeryDate', fromDateTimeInput(e.target.value))}
              required
            />
          </Field>
          {!isNew && (
            <Field label="Situação">
              <select className={input} value={draft.status} onChange={(e) => set('status', e.target.value as PatientInput['status'])}>
                <option value="ativo">Em acompanhamento</option>
                <option value="alta">Alta</option>
              </select>
            </Field>
          )}
        </div>
      </Section>

      <Section icon={Stethoscope} title="Cirurgião responsável" hint="Contato exibido ao paciente para dúvidas e emergências.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome">
            <input className={input} value={draft.dentistName} onChange={(e) => set('dentistName', e.target.value)} />
          </Field>
          <Field label="Telefone">
            <input className={input} type="tel" value={draft.dentistPhone} onChange={(e) => set('dentistPhone', e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section icon={CalendarDays} title="Recuperação">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Duração esperada (dias)">
            <input
              className={input}
              type="number"
              min={1}
              max={120}
              value={draft.routine.expectedRecoveryDays}
              onChange={(e) => setRoutine('expectedRecoveryDays', Number(e.target.value))}
            />
          </Field>
          <Field label="Retorno agendado (opcional)">
            <input
              className={input}
              type="date"
              value={draft.routine.returnVisit ?? ''}
              onChange={(e) => setRoutine('returnVisit', e.target.value || null)}
            />
          </Field>
        </div>
      </Section>

      <Section icon={Pill} title={`Medicações (${meds.length})`}>
        <div className="space-y-3">
          {meds.map((med) => (
            <MedEditor key={med.id} med={med} onChange={(patch) => updateMed(med.id, patch)} onRemove={() => setRoutine('meds', meds.filter((m) => m.id !== med.id))} />
          ))}
          {meds.length === 0 && <p className="text-sm text-slate-500">Nenhuma medicação prescrita.</p>}
        </div>
        <div className="mt-3 space-y-2">
          <p className="text-xs font-bold text-slate-500">Adicionar:</p>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(MED_PRESETS).map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => setRoutine('meds', [...meds, medFromPreset(preset, draft.surgeryDate)])}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:border-teal-500 hover:text-teal-700 dark:border-slate-700 dark:text-slate-300"
              >
                + {preset.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setRoutine('meds', [
                  ...meds,
                  medFromPreset(
                    { name: '', dose: '', type: '', color: 'violet', intervalHours: 8, asNeeded: false, totalDays: 5 },
                    draft.surgeryDate,
                  ),
                ])
              }
              className="rounded-full border border-dashed border-teal-500 px-3 py-1 text-xs font-bold text-teal-700 dark:text-teal-300"
            >
              + Outra medicação
            </button>
          </div>
        </div>
      </Section>

      <Section
        icon={ListChecks}
        title={`Cuidados por fase (${careTips.length})`}
        hint="Cada orientação aparece na tela inicial do paciente entre os dias indicados (dia 1 = dia da cirurgia)."
      >
        <div className="space-y-2">
          {careTips.map((tip) => (
            <div key={tip.id} className="flex flex-col gap-2 rounded-xl border border-slate-100 p-2 sm:flex-row sm:items-center dark:border-slate-800">
              <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-slate-500">
                Dia
                <input
                  aria-label="Do dia"
                  type="number"
                  min={1}
                  className={cn(field, 'w-16 px-2 py-2')}
                  value={tip.fromDay}
                  onChange={(e) => updateTip(tip.id, { fromDay: Number(e.target.value) })}
                />
                até
                <input
                  aria-label="Até o dia"
                  type="number"
                  min={tip.fromDay}
                  className={cn(field, 'w-16 px-2 py-2')}
                  value={tip.toDay}
                  onChange={(e) => updateTip(tip.id, { toDay: Number(e.target.value) })}
                />
              </div>
              <input
                aria-label="Orientação"
                className={input}
                placeholder="Ex.: Compressa de gelo 15 min sim, 15 min não"
                value={tip.text}
                onChange={(e) => updateTip(tip.id, { text: e.target.value })}
              />
              <RemoveButton label="Remover cuidado" onClick={() => setRoutine('careTips', careTips.filter((t) => t.id !== tip.id))} />
            </div>
          ))}
          {careTips.length === 0 && <p className="text-sm text-slate-500">Nenhuma orientação cadastrada.</p>}
        </div>
        <button
          type="button"
          onClick={() => setRoutine('careTips', [...careTips, { id: crypto.randomUUID(), fromDay: 1, toDay: 7, text: '' }])}
          className={cn(buttonStyles.secondary, 'mt-3 px-3 py-2')}
        >
          <Plus className="size-4" />
          Adicionar cuidado
        </button>
      </Section>

      <Section icon={NotebookPen} title="Anotações internas" hint="Visíveis apenas para a equipe.">
        <textarea className={input} rows={3} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
      </Section>

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 flex justify-end gap-2 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur md:bottom-4 dark:border-slate-800 dark:bg-slate-900/95">
        <button type="button" onClick={onCancel} className={buttonStyles.secondary}>
          Cancelar
        </button>
        <button type="submit" disabled={saving} className={buttonStyles.primary}>
          {saving ? 'Salvando…' : submitLabel}
        </button>
      </div>
    </form>
  )
}

function MedEditor({ med, onChange, onRemove }: { med: Medication; onChange: (patch: Partial<Medication>) => void; onRemove: () => void }) {
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
      <div className="flex items-center gap-2">
        <div className="flex gap-1" role="radiogroup" aria-label="Cor">
          {(Object.keys(MED_COLOR) as MedColor[]).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={med.color === c}
              aria-label={c}
              onClick={() => onChange({ color: c })}
              className={cn('size-5 rounded-full', MED_COLOR[c], med.color === c && 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900')}
            />
          ))}
        </div>
        <input
          aria-label="Nome da medicação"
          className={cn(input, 'font-bold')}
          placeholder="Nome e concentração"
          value={med.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
        <RemoveButton label="Remover medicação" onClick={onRemove} />
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
        <input
          aria-label="Posologia"
          className={input}
          placeholder="Posologia (ex.: 1 comprimido de 8 em 8 horas)"
          value={med.dose}
          onChange={(e) => onChange({ dose: e.target.value })}
        />
        <input aria-label="Classe" className={input} placeholder="Classe" value={med.type} onChange={(e) => onChange({ type: e.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-1.5 whitespace-nowrap">
          A cada
          <select
            className={cn(field, 'px-2 py-1.5')}
            value={INTERVALS.includes(med.intervalHours) ? med.intervalHours : 'outro'}
            onChange={(e) => e.target.value !== 'outro' && onChange({ intervalHours: Number(e.target.value) })}
          >
            {INTERVALS.map((h) => (
              <option key={h} value={h}>
                {h} h
              </option>
            ))}
            {!INTERVALS.includes(med.intervalHours) && <option value="outro">{med.intervalHours} h</option>}
          </select>
        </label>
        <label className="flex items-center gap-1.5 whitespace-nowrap">
          por
          <input
            type="number"
            min={1}
            max={90}
            className={cn(field, 'w-16 px-2 py-1.5')}
            value={med.totalDays}
            onChange={(e) => onChange({ totalDays: Number(e.target.value) })}
          />
          dias
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" className="size-4 accent-teal-600" checked={med.asNeeded} onChange={(e) => onChange({ asNeeded: e.target.checked })} />
          Só se houver dor/sintoma
        </label>
      </div>
    </div>
  )
}

function Section({ icon: Icon, title, hint, children }: { icon: LucideIcon; title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 font-extrabold text-slate-900 dark:text-white">
          <Icon className="size-4 text-teal-600" />
          {title}
        </h2>
        {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      </div>
      {children}
    </Card>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</span>
      {children}
    </label>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="shrink-0 self-end rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:self-auto dark:hover:bg-rose-950/40"
    >
      <Trash2 className="size-4" />
    </button>
  )
}
