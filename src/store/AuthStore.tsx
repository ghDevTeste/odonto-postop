import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ApiError, api, setUnauthorizedHandler } from '../lib/api'
import type { SessionInfo } from '../types'

interface AuthStore {
  status: 'loading' | 'ready'
  info: SessionInfo | null
  loginSurgeon: (email: string, password: string) => Promise<void>
  loginPatient: (phone: string, code: string) => Promise<void>
  register: (input: { name: string; email: string; phone: string; password: string }) => Promise<void>
  logout: () => Promise<void>
  /** Sessão encerrada pelo servidor (ex.: dados de demonstração restaurados). */
  clearSession: () => void
  /** Mensagem curta exibida como aviso flutuante. */
  toast: string | null
  notify: (message: string) => void
}

const AuthContext = createContext<AuthStore | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStore['status']>('loading')
  const [info, setInfo] = useState<SessionInfo | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const clearSession = useCallback(() => setInfo(null), [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setInfo(null)
      setToast('Sua sessão expirou. Entre novamente.')
    })
    api.auth
      .me()
      .then(setInfo)
      .catch((err) => {
        // 401 = ninguém logado; outros erros (sem rede) também levam à tela de login.
        if (!(err instanceof ApiError) || err.status !== 401) setToast((err as Error).message)
      })
      .finally(() => setStatus('ready'))
    return () => setUnauthorizedHandler(null)
  }, [])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 3500)
    return () => window.clearTimeout(id)
  }, [toast])

  const store = useMemo<AuthStore>(
    () => ({
      status,
      info,
      loginSurgeon: async (email, password) => setInfo(await api.auth.loginSurgeon(email, password)),
      loginPatient: async (phone, code) => setInfo(await api.auth.loginPatient(phone, code)),
      register: async (input) => setInfo(await api.auth.register(input)),
      logout: async () => {
        try {
          await api.auth.logout()
        } finally {
          setInfo(null)
        }
      },
      clearSession,
      toast,
      notify: setToast,
    }),
    [status, info, toast, clearSession],
  )

  return <AuthContext.Provider value={store}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react/only-export-components
export function useAuth(): AuthStore {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>')
  return ctx
}
