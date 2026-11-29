// Medicações pré-definidas (atalhos do editor de rotina) e as rotinas dos pacientes de demonstração.
// Este módulo é compartilhado com o servidor (src/lib/seed.ts), por isso só tem imports de tipo.
import type { CareTip, Medication, Routine } from '../types.ts'

export type MedPreset = Omit<Medication, 'id' | 'startDate' | 'takenAt'>
export type CareTipPreset = Omit<CareTip, 'id'>

export const MED_PRESETS = {
  amoxicilina: {
    name: 'Amoxicilina 875 mg',
    dose: '1 comprimido de 8 em 8 horas',
    type: 'Antibiótico',
    color: 'indigo',
    intervalHours: 8,
    asNeeded: false,
    totalDays: 7,
  },
  dipirona: {
    name: 'Dipirona 1 g',
    dose: '1 comprimido de 6 em 6 horas, se houver dor',
    type: 'Analgésico',
    color: 'rose',
    intervalHours: 6,
    asNeeded: true,
    totalDays: 5,
  },
  paracetamol: {
    name: 'Paracetamol 750 mg',
    dose: '1 comprimido de 6 em 6 horas, se houver dor',
    type: 'Analgésico',
    color: 'rose',
    intervalHours: 6,
    asNeeded: true,
    totalDays: 5,
  },
  dexametasona: {
    name: 'Dexametasona 4 mg',
    dose: '1 comprimido ao dia',
    type: 'Anti-inflamatório',
    color: 'amber',
    intervalHours: 24,
    asNeeded: false,
    totalDays: 3,
  },
  ibuprofeno: {
    name: 'Ibuprofeno 600 mg',
    dose: '1 comprimido de 8 em 8 horas',
    type: 'Anti-inflamatório',
    color: 'amber',
    intervalHours: 8,
    asNeeded: false,
    totalDays: 3,
  },
  clorexidina: {
    name: 'Clorexidina 0,12%',
    dose: 'Bochecho suave de 15 ml por 1 minuto, 12/12 h (após 24 h)',
    type: 'Antisséptico bucal',
    color: 'sky',
    intervalHours: 12,
    asNeeded: false,
    totalDays: 7,
  },
} satisfies Record<string, MedPreset>

const FIRST_DAYS: CareTipPreset[] = [
  { fromDay: 1, toDay: 2, text: 'Compressa de gelo no rosto, do lado operado: 15 min sim, 15 min não.' },
  { fromDay: 1, toDay: 2, text: 'Alimentação fria ou gelada e pastosa (sorvete, iogurte, vitaminas).' },
  { fromDay: 1, toDay: 2, text: 'Não faça bochechos, não cuspa e não use canudo.' },
  { fromDay: 1, toDay: 3, text: 'Durma com a cabeceira mais elevada.' },
]

const ALWAYS: CareTipPreset[] = [
  { fromDay: 1, toDay: 7, text: 'Não fume e não consuma bebidas alcoólicas.' },
  { fromDay: 1, toDay: 7, text: 'Evite esforço físico e academia.' },
]

export interface Protocol {
  id: string
  name: string
  expectedRecoveryDays: number
  meds: MedPreset[]
  careTips: CareTipPreset[]
}

export const PROTOCOLS: Protocol[] = [
  {
    id: 'sisos',
    name: 'Extração de sisos',
    expectedRecoveryDays: 7,
    meds: [MED_PRESETS.amoxicilina, MED_PRESETS.dipirona, MED_PRESETS.dexametasona],
    careTips: [
      ...FIRST_DAYS,
      { fromDay: 3, toDay: 7, text: 'A partir de agora, compressas mornas ajudam a reduzir o inchaço.' },
      { fromDay: 3, toDay: 7, text: 'Alimentos mornos e macios; evite grãos e farelos que ficam no local.' },
      { fromDay: 2, toDay: 7, text: 'Escove os dentes com escova macia, com cuidado na região operada.' },
      ...ALWAYS,
      { fromDay: 7, toDay: 10, text: 'Confirme com a clínica a data de retorno para remoção dos pontos.' },
    ],
  },
  {
    id: 'implante',
    name: 'Implante dentário',
    expectedRecoveryDays: 10,
    meds: [MED_PRESETS.amoxicilina, MED_PRESETS.ibuprofeno, MED_PRESETS.paracetamol, MED_PRESETS.clorexidina],
    careTips: [
      ...FIRST_DAYS,
      { fromDay: 1, toDay: 14, text: 'Não mastigue do lado do implante.' },
      { fromDay: 2, toDay: 14, text: 'Higienize a região com escova extramacia, sem pressionar o implante.' },
      { fromDay: 1, toDay: 14, text: 'Use a prótese provisória apenas conforme a orientação do cirurgião.' },
      ...ALWAYS,
    ],
  },
  {
    id: 'enxerto',
    name: 'Enxerto ósseo',
    expectedRecoveryDays: 14,
    meds: [MED_PRESETS.amoxicilina, MED_PRESETS.dexametasona, MED_PRESETS.dipirona, MED_PRESETS.clorexidina],
    careTips: [
      ...FIRST_DAYS,
      { fromDay: 1, toDay: 14, text: 'Não pressione a região do enxerto com a língua ou os dedos.' },
      { fromDay: 1, toDay: 14, text: 'Evite assoar o nariz com força e espirre com a boca aberta.' },
      { fromDay: 3, toDay: 14, text: 'Alimentação macia, mastigando do lado oposto.' },
      ...ALWAYS,
    ],
  },
]

export function medFromPreset(preset: MedPreset, surgeryDate: string): Medication {
  return { ...preset, id: crypto.randomUUID(), startDate: surgeryDate, takenAt: [] }
}

export function buildRoutine(protocol: Protocol, surgeryDate: string): Routine {
  return {
    expectedRecoveryDays: protocol.expectedRecoveryDays,
    returnVisit: null,
    meds: protocol.meds.map((m) => medFromPreset(m, surgeryDate)),
    careTips: protocol.careTips.map((t) => ({ ...t, id: crypto.randomUUID() })),
  }
}

export function careTipsForDay(tips: CareTip[], day: number): CareTip[] {
  return tips.filter((t) => day >= t.fromDay && day <= t.toDay)
}
