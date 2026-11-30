// Compartilhamento de dados por link (WhatsApp, e-mail…), sem servidor.
// O app do outro lado recebe o link, lê o conteúdo e o junta aos dados do aparelho.
//  · cirurgião → paciente: cadastro e rotina (link enviado junto com o código de acesso);
//  · paciente → cirurgião: check-ins e doses registrados (link enviado junto com o relatório).
import type { CheckInRecord } from '../types'
import { ApiError } from './apiError'
import type { StoredPatient } from './dbTypes'

export type SharePayload =
  | { t: 'patient'; patient: StoredPatient }
  | {
      t: 'checkin'
      patientId: string
      patientName: string
      /** Check-ins mais recentes (o cirurgião junta aos que já tem). */
      checkIns: CheckInRecord[]
      /** Horários das doses registradas, por medicação. */
      doses: Record<string, string[]>
    }

const encoder = new TextEncoder()
const decoder = new TextDecoder()

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) => {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

async function transform(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  const out = new Blob([bytes]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

/** Texto curto e seguro para URL com o conteúdo comprimido. */
export async function encodeShare(payload: SharePayload): Promise<string> {
  const packed = await transform(encoder.encode(JSON.stringify(payload)), new CompressionStream('deflate-raw'))
  return toBase64Url(packed)
}

export async function decodeShare(token: string): Promise<SharePayload> {
  try {
    const json = decoder.decode(await transform(fromBase64Url(token), new DecompressionStream('deflate-raw')))
    const payload = JSON.parse(json) as SharePayload
    if (payload?.t === 'patient' || payload?.t === 'checkin') return payload
  } catch {
    // cai no erro abaixo
  }
  throw new ApiError(400, 'Este link está incompleto ou danificado. Peça para enviarem de novo.')
}

/** Endereço do app que abre a tela de recebimento já com o conteúdo. */
export function shareLink(token: string): string {
  const { origin, pathname } = window.location
  return `${origin}${pathname}#/receber?d=${token}`
}

/** Encontra o conteúdo em um link ou em uma mensagem inteira colada pelo usuário. */
export function extractToken(text: string): string | null {
  return /[?&#]d=([A-Za-z0-9_-]{20,})/.exec(text)?.[1] ?? null
}
