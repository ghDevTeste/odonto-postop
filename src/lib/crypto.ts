// Hash de senhas/códigos com Web Crypto (PBKDF2), igual no navegador e no Node (script gen-db).
// Atenção: o db.json é um arquivo público; o hash só dificulta ler a senha, não impede quem baixar o arquivo.
const ITERATIONS = 100_000
const encoder = new TextEncoder()

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))

async function derive(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

/** Gera "pbkdf2$<iterações>$<salt>$<hash>". */
export async function hashSecret(secret: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(secret, salt, ITERATIONS)
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`
}

export async function verifySecret(secret: string, stored: string): Promise<boolean> {
  const [scheme, iterations, salt, hash] = stored.split('$')
  if (scheme !== 'pbkdf2' || !iterations || !salt || !hash) return false
  try {
    const expected = fromBase64(hash)
    const actual = await derive(secret, fromBase64(salt), Number(iterations))
    let diff = expected.length ^ actual.length
    for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ (actual[i] ?? 0)
    return diff === 0
  } catch {
    return false
  }
}

/** Código numérico de 6 dígitos para o paciente entrar no app. */
export const newAccessCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
