export type TriageLevel = 'VERDE' | 'AMARELO' | 'VERMELHO'
export type PainEvolution = 'melhorou' | 'estavel' | 'piorou'
export type Swelling = 'leve' | 'moderado' | 'aumentando'
export type Bleeding = 'ausente' | 'saliva_rosada' | 'ativo'
export type ParesthesiaSite = 'labio' | 'lingua' | 'queixo'
export type PainType =
  | 'aguda'
  | 'pulsatil'
  | 'espontanea'
  | 'intermitente'
  | 'sensibilidade'
  | 'mastigacao'

export interface CheckInForm {
  painLevel: number
  painTypes: PainType[]
  evolution24h: PainEvolution
  swelling: Swelling
  bleeding: Bleeding
  paresthesia: ParesthesiaSite[]
  fever: boolean
  trismus: boolean
  difficultySwallowing: boolean
  medsTakenOnTime: boolean
  notes: string
}

export interface TriageFlag {
  label: string
  severity: 'alta' | 'media'
}

export interface TriageResult {
  level: TriageLevel
  score: number
  flags: TriageFlag[]
}

export interface CheckInRecord {
  id: string
  createdAt: string
  form: CheckInForm
  triage: TriageResult
}

export type MedColor = 'indigo' | 'rose' | 'amber' | 'sky' | 'violet'

export interface Medication {
  id: string
  name: string
  dose: string
  type: string
  color: MedColor
  intervalHours: number
  /** "Se necessário": só é tomado em caso de sintoma, respeitando o intervalo mínimo. */
  asNeeded: boolean
  /** Início do tratamento; ao salvar a rotina, recebe a data da cirurgia. */
  startDate: string
  totalDays: number
  /** Horários (ISO) em que as doses foram registradas, mais recente primeiro. */
  takenAt: string[]
}

export interface HealingPhoto {
  id: string
  createdAt: string
  notes: string
  /** Imagem comprimida em data URL; ausente nos registros de demonstração. */
  dataUrl?: string
}

/** Orientação exibida ao paciente entre os dias indicados da recuperação (inclusive). */
export interface CareTip {
  id: string
  fromDay: number
  toDay: number
  text: string
}

/** Rotina pós-cirúrgica personalizada pelo cirurgião. */
export interface Routine {
  expectedRecoveryDays: number
  /** Data do retorno agendado (AAAA-MM-DD). */
  returnVisit: string | null
  meds: Medication[]
  careTips: CareTip[]
}

export type PatientStatus = 'ativo' | 'alta'

export interface PatientRecord {
  id: string
  name: string
  phone: string
  procedure: string
  surgeryDate: string
  dentistName: string
  dentistPhone: string
  /** Anotações internas da equipe; não aparecem para o paciente. */
  notes: string
  status: PatientStatus
  routine: Routine
  checkIns: CheckInRecord[]
  createdAt: string
  updatedAt: string
}

/** Campos editáveis pelo portal (o restante é controlado pelo servidor). */
export type PatientInput = Omit<PatientRecord, 'id' | 'checkIns' | 'createdAt' | 'updatedAt'>

export type Role = 'paciente' | 'cirurgiao'

export interface SurgeonProfile {
  id: string
  name: string
  email: string
  phone: string
}

export type Session =
  | { role: 'cirurgiao'; surgeon: SurgeonProfile }
  | { role: 'paciente'; patient: { id: string; name: string } }

export interface SessionInfo {
  session: Session
  /** Restaurar a demonstração só existe fora de produção. */
  canResetDemo: boolean
}
