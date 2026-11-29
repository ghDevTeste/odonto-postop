import { useEffect, useRef, useState } from 'react'
import type { Medication } from '../types'
import { getDoseStatus } from './medication'

const supported = typeof window !== 'undefined' && 'Notification' in window

/**
 * Dispara uma notificação do navegador quando uma dose fica pendente
 * (enquanto o app estiver aberto). Cada horário é notificado uma única vez.
 */
export function useMedicationReminders(meds: Medication[], now: number) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    supported ? Notification.permission : 'unsupported',
  )
  const notified = useRef(new Set<string>())

  useEffect(() => {
    if (permission !== 'granted') return
    for (const med of meds) {
      const status = getDoseStatus(med, now)
      if (status.kind !== 'em-breve' && status.kind !== 'atrasada' && status.kind !== 'agora') continue
      const key = `${med.id}:${med.takenAt[0] ?? 'first'}`
      if (notified.current.has(key)) continue
      notified.current.add(key)
      new Notification(`Hora do remédio: ${med.name}`, {
        body: med.dose,
        icon: `${import.meta.env.BASE_URL}favicon.svg`,
        tag: key,
      })
    }
  }, [meds, now, permission])

  const request = async () => {
    if (!supported) return
    setPermission(await Notification.requestPermission())
  }

  return { permission, request }
}
