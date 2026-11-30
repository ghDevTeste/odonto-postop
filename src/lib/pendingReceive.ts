/** Link de check-in aberto antes de o cirurgião entrar: é recebido assim que ele fizer login. */
export const PENDING_RECEIVE_KEY = 'odontopostop:pending-receive'

export function takePendingReceive(): string | null {
  try {
    const token = localStorage.getItem(PENDING_RECEIVE_KEY)
    if (token) localStorage.removeItem(PENDING_RECEIVE_KEY)
    return token
  } catch {
    return null
  }
}
