// Utilitários de autenticação: hash de senhas/códigos, tokens de sessão, cookies e limite de tentativas.
import { createHash, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb) as (secret: string, salt: Buffer, keylen: number) => Promise<Buffer>
const KEY_LENGTH = 32

export const SESSION_COOKIE = 'postop_sid'
export const SESSION_DAYS = 30

/** Gera "scrypt$<salt>$<hash>" para senhas e códigos de acesso. */
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(secret, salt, KEY_LENGTH)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64')
  const key = await scrypt(secret, Buffer.from(salt, 'base64'), expected.length)
  return timingSafeEqual(key, expected)
}

/** Código numérico de 6 dígitos para o paciente entrar no app. */
export const newAccessCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

export const newSessionToken = () => randomBytes(32).toString('base64url')

/** Só o hash do token fica no banco; um vazamento do db.json não expõe sessões válidas. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {}
  for (const part of header?.split(';') ?? []) {
    const index = part.indexOf('=')
    if (index > 0) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return cookies
}

export function sessionCookie(token: string | null, secure: boolean): string {
  const attrs = ['Path=/', 'HttpOnly', 'SameSite=Lax', secure && 'Secure'].filter(Boolean).join('; ')
  return token
    ? `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_DAYS * 86_400}; ${attrs}`
    : `${SESSION_COOKIE}=; Max-Age=0; ${attrs}`
}

/** Bloqueia uma chave (ex.: IP + login) após `max` falhas dentro da janela. */
export function createRateLimiter(max: number, windowMs: number) {
  const failures = new Map<string, { count: number; resetAt: number }>()
  return {
    isBlocked(key: string): boolean {
      const entry = failures.get(key)
      if (!entry) return false
      if (Date.now() > entry.resetAt) {
        failures.delete(key)
        return false
      }
      return entry.count >= max
    },
    fail(key: string) {
      const entry = failures.get(key)
      if (!entry || Date.now() > entry.resetAt) failures.set(key, { count: 1, resetAt: Date.now() + windowMs })
      else entry.count++
    },
    clear(key: string) {
      failures.delete(key)
    },
  }
}
