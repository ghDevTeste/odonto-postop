import { useEffect } from 'react'
import { usePersistentState } from './usePersistentState'

export type Theme = 'light' | 'dark'

const KEY = 'odontopostop:theme'

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#020617' : '#0d9488')
}

/** Aplica o tema salvo (ou o do sistema) imediatamente, fora do React. */
export function applyStoredTheme() {
  let theme = systemTheme()
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (stored === 'light' || stored === 'dark') theme = stored
  } catch {
    // armazenamento indisponível
  }
  apply(theme)
}

export function useTheme() {
  const [theme, setTheme] = usePersistentState<Theme>(KEY, systemTheme)

  useEffect(() => apply(theme), [theme])

  const toggle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  return { theme, toggle }
}
