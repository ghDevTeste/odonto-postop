import type { CheckInForm, CheckInRecord, PatientInput, PatientRecord, SessionInfo } from '../types'

export class ApiError extends Error {
  readonly status: number
  readonly details: string[]
  constructor(status: number, message: string, details: string[] = []) {
    super(message)
    this.status = status
    this.details = details
  }
}

/** Chamado quando a sessão expira (401), para levar o usuário de volta ao login. */
let onUnauthorized: (() => void) | null = null
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        // Exigido pelo servidor em toda escrita (proteção CSRF).
        'X-OdontoPostOp': '1',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Sem conexão com o servidor. Verifique a internet e tente de novo.')
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) onUnauthorized?.()
    throw new ApiError(res.status, data?.error ?? `Erro ${res.status}`, data?.details)
  }
  return data as T
}

const patient = (id: string) => `/patients/${encodeURIComponent(id)}`

export interface NewPatientResult {
  patient: PatientRecord
  accessCode: string
}

export const api = {
  auth: {
    me: () => request<SessionInfo>('GET', '/auth/me'),
    loginSurgeon: (email: string, password: string) =>
      request<SessionInfo>('POST', '/auth/login', { role: 'cirurgiao', email, password }),
    loginPatient: (phone: string, code: string) =>
      request<SessionInfo>('POST', '/auth/login', { role: 'paciente', phone, code }),
    register: (input: { name: string; email: string; phone: string; password: string }) =>
      request<SessionInfo>('POST', '/auth/register', input),
    logout: () => request<void>('POST', '/auth/logout'),
  },

  /** Conta de cirurgião. */
  surgeon: {
    listPatients: () => request<PatientRecord[]>('GET', '/patients'),
    createPatient: (input: PatientInput) => request<NewPatientResult>('POST', '/patients', input),
    updatePatient: (id: string, input: PatientInput) => request<PatientRecord>('PUT', patient(id), input),
    deletePatient: (id: string) => request<void>('DELETE', patient(id)),
    newAccessCode: (id: string) => request<{ accessCode: string }>('POST', `${patient(id)}/access-code`),
    resetDemo: () => request<void>('POST', '/reset'),
  },

  /** Conta de paciente (sempre o próprio cadastro). */
  me: {
    patient: () => request<PatientRecord>('GET', '/me/patient'),
    addCheckIn: (form: CheckInForm) =>
      request<{ patient: PatientRecord; record: CheckInRecord }>('POST', '/me/checkins', form),
    takeDose: (medId: string) => request<PatientRecord>('POST', `/me/meds/${encodeURIComponent(medId)}/doses`),
    undoDose: (medId: string) => request<PatientRecord>('DELETE', `/me/meds/${encodeURIComponent(medId)}/doses`),
  },
}
