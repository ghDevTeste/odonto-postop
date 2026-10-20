import { useCallback, useEffect, useState } from 'react'

/** Intervalo de atualização automática (ex.: o portal ver check-ins novos). */
const REFRESH_MS = 30_000

/**
 * Carrega dados do servidor, recarregando a cada 30 s com a aba visível e ao voltar o foco.
 * Depois do primeiro carregamento, falhas mantêm os dados atuais e só preenchem `error`.
 */
export function useRemoteData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setData(await load())
      setStatus('ready')
      setError(null)
    } catch (err) {
      setError((err as Error).message)
      setStatus((s) => (s === 'ready' ? s : 'error'))
    }
  }, [load])

  useEffect(() => {
    // O estado só muda depois da resposta do servidor (assíncrono), não durante o efeito.
    // eslint-disable-next-line react/set-state-in-effect
    void reload()
    const tick = () => document.visibilityState === 'visible' && void reload()
    const id = window.setInterval(tick, REFRESH_MS)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [reload])

  return { data, setData, status, error, reload }
}
