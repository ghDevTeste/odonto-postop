import { describe, expect, it } from 'vitest'
import type { CheckInForm } from '../types'
import { evaluateTriage } from './triage'

const base: CheckInForm = {
  painLevel: 2,
  painTypes: [],
  evolution24h: 'melhorou',
  swelling: 'leve',
  bleeding: 'ausente',
  paresthesia: [],
  fever: false,
  trismus: false,
  difficultySwallowing: false,
  medsTakenOnTime: true,
  notes: '',
}

describe('evaluateTriage', () => {
  it('classifica evolução sem sinais como VERDE', () => {
    expect(evaluateTriage(base)).toEqual({ level: 'VERDE', score: 0, flags: [] })
  })

  it.each<[string, Partial<CheckInForm>]>([
    ['parestesia', { paresthesia: ['queixo'] }],
    ['sangramento ativo', { bleeding: 'ativo' }],
    ['febre', { fever: true }],
    ['dor tardia piorando', { evolution24h: 'piorou', painLevel: 6 }],
  ])('%s isoladamente gera VERMELHO', (_, patch) => {
    const result = evaluateTriage({ ...base, ...patch })
    expect(result.level).toBe('VERMELHO')
    expect(result.flags[0].severity).toBe('alta')
  })

  it.each<[string, Partial<CheckInForm>]>([
    ['trismo', { trismus: true }],
    ['dificuldade para engolir', { difficultySwallowing: true }],
    ['inchaço aumentando', { swelling: 'aumentando' }],
    ['medicação atrasada', { medsTakenOnTime: false }],
    ['dor ≥ 8 sem piora', { painLevel: 8 }],
  ])('%s isoladamente gera AMARELO', (_, patch) => {
    expect(evaluateTriage({ ...base, ...patch }).level).toBe('AMARELO')
  })

  it('soma sinais de atenção até chegar ao VERMELHO', () => {
    const result = evaluateTriage({ ...base, trismus: true, medsTakenOnTime: false })
    expect(result.score).toBe(7)
    expect(result.level).toBe('VERMELHO')
  })

  it('não conta dor intensa duas vezes quando já há suspeita de alveolite', () => {
    const result = evaluateTriage({ ...base, evolution24h: 'piorou', painLevel: 9 })
    expect(result.flags).toHaveLength(1)
    expect(result.score).toBe(7)
  })

  it('dor alta mas melhorando não é sinal de alveolite', () => {
    expect(evaluateTriage({ ...base, painLevel: 6, evolution24h: 'melhorou' }).level).toBe('VERDE')
  })
})
