import type { Medication } from '../types'
import { DAY, HOUR, MINUTE, isSameDay } from './time'

export type DoseStatus =
  | { kind: 'concluido' }
  | { kind: 'agora' }
  | { kind: 'atrasada'; dueAt: number }
  | { kind: 'em-breve'; dueAt: number }
  | { kind: 'aguardando'; dueAt: number }
  | { kind: 'se-necessario'; availableAt: number | null }

/** Antecedência com que a dose já pode ser registrada. */
export const EARLY_WINDOW = 30 * MINUTE
/** Tolerância após o horário antes de considerar a dose atrasada. */
export const LATE_TOLERANCE = 15 * MINUTE

export function courseDay(med: Medication, now: number): number {
  // Cirurgia ainda no futuro: o tratamento conta como dia 1 (nunca dia 0 ou negativo).
  return Math.max(1, Math.floor((now - new Date(med.startDate).getTime()) / DAY) + 1)
}

export function getDoseStatus(med: Medication, now: number): DoseStatus {
  if (courseDay(med, now) > med.totalDays) return { kind: 'concluido' }

  const last = med.takenAt[0] ? new Date(med.takenAt[0]).getTime() : null
  const dueAt = last === null ? null : last + med.intervalHours * HOUR

  if (med.asNeeded) {
    return { kind: 'se-necessario', availableAt: dueAt !== null && dueAt > now ? dueAt : null }
  }
  if (dueAt === null) return { kind: 'agora' }
  if (now > dueAt + LATE_TOLERANCE) return { kind: 'atrasada', dueAt }
  if (now >= dueAt - EARLY_WINDOW) return { kind: 'em-breve', dueAt }
  return { kind: 'aguardando', dueAt }
}

export function canTakeNow(status: DoseStatus): boolean {
  switch (status.kind) {
    case 'agora':
    case 'atrasada':
    case 'em-breve':
      return true
    case 'se-necessario':
      return status.availableAt === null
    default:
      return false
  }
}

export function dosesToday(med: Medication, now: number): number {
  return med.takenAt.filter((t) => isSameDay(t, now)).length
}

const PRIORITY: Record<DoseStatus['kind'], number> = {
  atrasada: 0,
  agora: 1,
  'em-breve': 2,
  aguardando: 3,
  'se-necessario': 4,
  concluido: 5,
}

/** Ordena para que doses que exigem ação apareçam primeiro. */
export function statusPriority(status: DoseStatus): number {
  return PRIORITY[status.kind]
}
