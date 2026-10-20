import { useEffect, useState } from 'react'

/** useState sincronizado com localStorage. Falhas de leitura/escrita caem no valor em memória. */
export function usePersistentState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      if (stored !== null) return JSON.parse(stored) as T
    } catch {
      // armazenamento indisponível ou corrompido
    }
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch (err) {
      console.warn(`Não foi possível salvar "${key}" no armazenamento local`, err)
    }
  }, [key, value])

  return [value, setValue] as const
}
