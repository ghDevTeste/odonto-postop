import type { PatientInput, PatientRecord } from '../types'
import { maskCode } from './mask'

/** Campos editáveis de um paciente já cadastrado. */
export function toInput({ id: _id, checkIns: _c, createdAt: _cr, updatedAt: _u, ...input }: PatientRecord): PatientInput {
  return input
}

/** Link da tela de login com o telefone do paciente já preenchido. */
export function patientLoginLink(phone: string): string {
  const { origin, pathname } = window.location
  return `${origin}${pathname}#/entrar?tel=${encodeURIComponent(phone)}`
}

/** Mensagem de boas-vindas com link e código de acesso, para enviar ao paciente. */
export function accessMessage(name: string, phone: string, code: string): string {
  return [
    `Olá, ${name.split(' ')[0]}! Seu acompanhamento pós-operatório já está disponível.`,
    '',
    `Acesse: ${patientLoginLink(phone)}`,
    `Seu código de acesso: *${maskCode(code)}*`,
    '',
    'Dica: depois de entrar, adicione o app à tela de início do celular.',
  ].join('\n')
}

/** ISO → valor de <input type="datetime-local"> no fuso local. */
export function toDateTimeInput(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function fromDateTimeInput(value: string): string {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}

/** "AAAA-MM-DD" → "seg., 26/10". */
export function formatDateOnly(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  })
}
