import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const INSTALLED_QUERY = '(display-mode: fullscreen), (display-mode: standalone)'

function isInstalled(): boolean {
  return (
    window.matchMedia(INSTALLED_QUERY).matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** iPhone/iPad não suportam a API de tela cheia nem o prompt de instalação. */
export const isIOS =
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Estado de instalação (PWA) e de tela cheia do app. */
export function useAppMode() {
  const [installed, setInstalled] = useState(isInstalled)
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [fullscreen, setFullscreen] = useState(() => document.fullscreenElement !== null)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setInstallPrompt(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
    }
    const onFullscreen = () => setFullscreen(document.fullscreenElement !== null)
    const media = window.matchMedia(INSTALLED_QUERY)
    const onMedia = () => setInstalled(isInstalled())

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    document.addEventListener('fullscreenchange', onFullscreen)
    media.addEventListener('change', onMedia)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      document.removeEventListener('fullscreenchange', onFullscreen)
      media.removeEventListener('change', onMedia)
    }
  }, [])

  const install = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    await installPrompt.userChoice
    setInstallPrompt(null)
  }

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    } catch {
      // o navegador pode recusar (ex.: sem gesto do usuário)
    }
  }

  return {
    installed,
    canInstall: installPrompt !== null,
    install,
    canFullscreen: document.fullscreenEnabled === true,
    fullscreen,
    toggleFullscreen,
  }
}
