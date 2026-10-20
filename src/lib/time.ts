import { useEffect, useState } from 'react'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** Data/hora atual, atualizada periodicamente para contagens regressivas. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/** Dia de recuperação (o dia da cirurgia é o dia 1). */
export function recoveryDay(surgeryDate: string, now: number): number {
  const start = new Date(surgeryDate)
  start.setHours(0, 0, 0, 0)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.max(1, Math.round((today.getTime() - start.getTime()) / DAY) + 1)
}

export function hoursSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / HOUR))
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / MINUTE))
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h}h` : `${h}h ${String(m).padStart(2, '0')}m`
}

export function isSameDay(a: string | number, b: string | number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })

export function formatTime(iso: string | number): string {
  return timeFmt.format(new Date(iso))
}

/** "Hoje, 09:30", "Ontem, 18:00" ou "17/10, 08:00". */
export function formatDayTime(iso: string | number, now: number): string {
  const d = new Date(iso)
  const day = isSameDay(d.getTime(), now)
    ? 'Hoje'
    : isSameDay(d.getTime(), now - DAY)
      ? 'Ontem'
      : dateFmt.format(d)
  return `${day}, ${timeFmt.format(d)}`
}
