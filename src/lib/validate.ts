import type {
  CareTip,
  CheckInForm,
  MedColor,
  Medication,
  PatientInput,
  PatientStatus,
} from '../types'

export class ValidationError extends Error {
  readonly errors: string[]
  constructor(errors: string[]) {
    super(errors.join('; '))
    this.errors = errors
  }
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback

/** Só dígitos, sem o código do país (55): o app guarda DDD + número (10 ou 11 dígitos). */
const phoneDigits = (v: unknown) => {
  const digits = str(v, 24).replace(/\D/g, '')
  return digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits
}

const MED_COLORS: readonly MedColor[] = ['indigo', 'rose', 'amber', 'sky', 'violet']
const STATUSES: readonly PatientStatus[] = ['ativo', 'alta']

function med(v: unknown, i: number, errors: string[]): Medication | null {
  if (!isObj(v)) return null
  const name = str(v.name, 120)
  if (!name) errors.push(`Medicação ${i + 1}: informe o nome`)
  return {
    id: str(v.id, 64) || crypto.randomUUID(),
    name,
    dose: str(v.dose, 200),
    type: str(v.type, 60),
    color: oneOf(v.color, MED_COLORS, 'indigo'),
    intervalHours: int(v.intervalHours, 1, 72, 8),
    asNeeded: v.asNeeded === true,
    totalDays: int(v.totalDays, 1, 90, 7),
    startDate: '',
    takenAt: [],
  }
}

function tip(v: unknown, i: number, errors: string[]): CareTip | null {
  if (!isObj(v)) return null
  const text = str(v.text, 300)
  if (!text) errors.push(`Cuidado ${i + 1}: escreva a orientação`)
  const fromDay = int(v.fromDay, 1, 365, 1)
  return { id: str(v.id, 64) || crypto.randomUUID(), fromDay, toDay: int(v.toDay, fromDay, 365, fromDay), text }
}

/** Valida e normaliza os dados de um paciente enviados pelo portal. */
export function parsePatientInput(body: unknown): PatientInput {
  if (!isObj(body)) throw new ValidationError(['Dados inválidos'])
  const errors: string[] = []

  const name = str(body.name, 120)
  const phone = phoneDigits(body.phone)
  const dentistName = str(body.dentistName, 120)
  const dentistPhone = phoneDigits(body.dentistPhone)
  const procedure = str(body.procedure, 200)
  const surgery = new Date(str(body.surgeryDate, 40))
  if (!name) errors.push('Informe o nome do paciente')
  if (phone.length < 10 || phone.length > 11) errors.push('Telefone do paciente inválido (DDD + número)')
  if (!dentistName) errors.push('Informe o nome do cirurgião responsável')
  if (dentistPhone.length < 10 || dentistPhone.length > 11) errors.push('Telefone do cirurgião inválido (DDD + número)')
  if (!procedure) errors.push('Informe o procedimento')
  if (Number.isNaN(surgery.getTime())) errors.push('Data da cirurgia inválida')

  const routine = isObj(body.routine) ? body.routine : {}
  const returnVisit = str(routine.returnVisit, 10)
  const meds = (Array.isArray(routine.meds) ? routine.meds : [])
    .slice(0, 30)
    .map((m, i) => med(m, i, errors))
    .filter((m) => m !== null)
  const careTips = (Array.isArray(routine.careTips) ? routine.careTips : [])
    .slice(0, 60)
    .map((t, i) => tip(t, i, errors))
    .filter((t) => t !== null)

  if (errors.length) throw new ValidationError(errors)

  return {
    name,
    phone,
    procedure,
    surgeryDate: surgery.toISOString(),
    dentistName,
    dentistPhone,
    notes: str(body.notes, 2000),
    status: oneOf(body.status, STATUSES, 'ativo'),
    routine: {
      expectedRecoveryDays: int(routine.expectedRecoveryDays, 1, 120, 7),
      returnVisit: /^\d{4}-\d{2}-\d{2}$/.test(returnVisit) ? returnVisit : null,
      meds,
      careTips,
    },
  }
}

const PAIN_TYPES = ['aguda', 'pulsatil', 'espontanea', 'intermitente', 'sensibilidade', 'mastigacao'] as const
const SITES = ['labio', 'lingua', 'queixo'] as const

export function parseCheckInForm(body: unknown): CheckInForm {
  if (!isObj(body)) throw new ValidationError(['Check-in inválido'])
  const list = <T extends string>(v: unknown, options: readonly T[]) =>
    Array.isArray(v) ? [...new Set(v.filter((x): x is T => options.includes(x as T)))] : []
  return {
    painLevel: int(body.painLevel, 0, 10, 0),
    painTypes: list(body.painTypes, PAIN_TYPES),
    evolution24h: oneOf(body.evolution24h, ['melhorou', 'estavel', 'piorou'], 'estavel'),
    swelling: oneOf(body.swelling, ['leve', 'moderado', 'aumentando'], 'leve'),
    bleeding: oneOf(body.bleeding, ['ausente', 'saliva_rosada', 'ativo'], 'ausente'),
    paresthesia: list(body.paresthesia, SITES),
    fever: body.fever === true,
    trismus: body.trismus === true,
    difficultySwallowing: body.difficultySwallowing === true,
    medsTakenOnTime: body.medsTakenOnTime !== false,
    notes: str(body.notes, 1000),
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function parseSurgeonRegistration(body: unknown) {
  if (!isObj(body)) throw new ValidationError(['Cadastro inválido'])
  const errors: string[] = []
  const name = str(body.name, 120)
  const email = str(body.email, 200).toLowerCase()
  const phone = phoneDigits(body.phone)
  const password = typeof body.password === 'string' ? body.password : ''
  if (!name) errors.push('Informe seu nome')
  if (!EMAIL_RE.test(email)) errors.push('E-mail inválido')
  if (phone.length < 10 || phone.length > 11) errors.push('Telefone inválido (DDD + número)')
  if (password.length < 8) errors.push('A senha precisa ter pelo menos 8 caracteres')
  if (password.length > 200) errors.push('Senha longa demais')
  if (errors.length) throw new ValidationError(errors)
  return { name, email, phone, password }
}

export type LoginInput =
  | { role: 'cirurgiao'; email: string; password: string }
  | { role: 'paciente'; phone: string; code: string }

export function parseLogin(body: unknown): LoginInput {
  if (!isObj(body)) throw new ValidationError(['Login inválido'])
  if (body.role === 'cirurgiao') {
    const email = str(body.email, 200).toLowerCase()
    const password = typeof body.password === 'string' ? body.password.slice(0, 200) : ''
    if (!email || !password) throw new ValidationError(['Informe e-mail e senha'])
    return { role: 'cirurgiao', email, password }
  }
  if (body.role === 'paciente') {
    const phone = str(body.phone, 20).replace(/\D/g, '')
    const code = str(body.code, 10).replace(/\D/g, '')
    if (!phone || code.length !== 6) throw new ValidationError(['Informe o telefone e o código de 6 dígitos'])
    return { role: 'paciente', phone, code }
  }
  throw new ValidationError(['Escolha entre paciente e cirurgião'])
}
