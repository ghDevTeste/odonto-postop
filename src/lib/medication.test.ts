import { describe, expect, it } from 'vitest'
import type { Medication } from '../types'
import { canTakeNow, getDoseStatus } from './medication'
import { DAY, HOUR, MINUTE } from './time'

const now = new Date('2026-10-19T12:00:00').getTime()
const iso = (t: number) => new Date(t).toISOString()

const med = (patch: Partial<Medication> = {}): Medication => ({
  id: 'm',
  name: 'Amoxicilina',
  dose: '1 cp',
  type: 'Antibiótico',
  color: 'indigo',
  intervalHours: 8,
  asNeeded: false,
  startDate: iso(now - DAY),
  totalDays: 7,
  takenAt: [],
  ...patch,
})

describe('getDoseStatus', () => {
  it('sem doses registradas pede a primeira agora', () => {
    expect(getDoseStatus(med(), now).kind).toBe('agora')
  })

  it('aguarda até a janela de antecedência', () => {
    const status = getDoseStatus(med({ takenAt: [iso(now - 2 * HOUR)] }), now)
    expect(status).toEqual({ kind: 'aguardando', dueAt: now + 6 * HOUR })
    expect(canTakeNow(status)).toBe(false)
  })

  it('libera a dose 30 min antes do horário', () => {
    const status = getDoseStatus(med({ takenAt: [iso(now - 8 * HOUR + 20 * MINUTE)] }), now)
    expect(status.kind).toBe('em-breve')
    expect(canTakeNow(status)).toBe(true)
  })

  it('marca atraso após a tolerância', () => {
    expect(getDoseStatus(med({ takenAt: [iso(now - 9 * HOUR)] }), now).kind).toBe('atrasada')
  })

  it('conclui o tratamento após o total de dias', () => {
    expect(getDoseStatus(med({ startDate: iso(now - 7 * DAY - HOUR) }), now).kind).toBe('concluido')
  })

  it('"se necessário" respeita o intervalo mínimo', () => {
    const blocked = getDoseStatus(med({ asNeeded: true, takenAt: [iso(now - HOUR)] }), now)
    expect(canTakeNow(blocked)).toBe(false)
    const free = getDoseStatus(med({ asNeeded: true, takenAt: [iso(now - 9 * HOUR)] }), now)
    expect(canTakeNow(free)).toBe(true)
  })
})
