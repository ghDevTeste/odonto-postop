import { Check, Pill, Undo2 } from 'lucide-react'
import { MED_COLOR } from '../lib/labels'
import { canTakeNow, courseDay, dosesToday, getDoseStatus, type DoseStatus } from '../lib/medication'
import { MINUTE, formatDuration, formatTime } from '../lib/time'
import { usePatientStore } from '../store/PatientStore'
import type { Medication } from '../types'
import { Card } from './ui'
import { buttonStyles, cn } from '../lib/styles'

function describeStatus(status: DoseStatus, now: number): { chip: string; text: string; tone: string } {
  const rose = 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
  const amber = 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
  const slate = 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
  const green = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'

  switch (status.kind) {
    case 'concluido':
      return { chip: 'Concluído', text: 'Tratamento finalizado', tone: green }
    case 'agora':
      return { chip: 'Pendente', text: 'Tome a primeira dose agora', tone: rose }
    case 'atrasada':
      return {
        chip: 'Atrasada',
        text: `Era às ${formatTime(status.dueAt)} · atraso de ${formatDuration(now - status.dueAt)}`,
        tone: rose,
      }
    case 'em-breve':
      return {
        chip: 'Agora',
        text:
          status.dueAt > now
            ? `Às ${formatTime(status.dueAt)} · em ${formatDuration(status.dueAt - now)}`
            : `Horário: ${formatTime(status.dueAt)}`,
        tone: amber,
      }
    case 'aguardando':
      return {
        chip: 'Em dia',
        text: `Próxima às ${formatTime(status.dueAt)} · em ${formatDuration(status.dueAt - now)}`,
        tone: green,
      }
    case 'se-necessario':
      return status.availableAt === null
        ? { chip: 'Se houver dor', text: 'Pode tomar se sentir dor', tone: slate }
        : {
            chip: 'Intervalo',
            text: `Liberado às ${formatTime(status.availableAt)} (em ${formatDuration(status.availableAt - now)})`,
            tone: slate,
          }
  }
}

export default function MedicationCard({ med, now }: { med: Medication; now: number }) {
  const { takeMed, undoLastDose } = usePatientStore()
  const status = getDoseStatus(med, now)
  const { chip, text, tone } = describeStatus(status, now)
  const day = Math.min(courseDay(med, now), med.totalDays)
  const lastTaken = med.takenAt[0]
  const canUndo = lastTaken !== undefined && now - new Date(lastTaken).getTime() < 15 * MINUTE

  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm',
              MED_COLOR[med.color],
            )}
          >
            <Pill className="size-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-extrabold text-slate-900 dark:text-white">{med.name}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {med.type} · {med.dose}
            </p>
          </div>
        </div>
        <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold', tone)}>{chip}</span>
      </div>

      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Dia {day} de {med.totalDays}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={cn('h-full rounded-full', MED_COLOR[med.color])}
            style={{ width: `${(day / med.totalDays) * 100}%` }}
          />
        </div>
        <span>{dosesToday(med, now)} dose(s) hoje</span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <p className="text-sm text-slate-600 dark:text-slate-300">{text}</p>
        <div className="flex gap-2">
          {canUndo && (
            <button onClick={() => undoLastDose(med.id)} className={cn(buttonStyles.secondary, 'px-3 py-2')}>
              <Undo2 className="size-4" />
              Desfazer
            </button>
          )}
          {status.kind !== 'concluido' && (
            <button
              onClick={() => takeMed(med.id)}
              disabled={!canTakeNow(status)}
              className={cn(buttonStyles.primary, 'px-3 py-2')}
            >
              <Check className="size-4" />
              Registrar dose
            </button>
          )}
        </div>
      </div>
    </Card>
  )
}
