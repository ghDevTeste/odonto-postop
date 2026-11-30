import { useEffect, useState } from 'react'

/** Gera um link de compartilhamento ao abrir a tela (assíncrono); `null` enquanto não fica pronto. */
export function useShareLink(build: () => Promise<string>, deps: readonly unknown[]): string | null {
  const [link, setLink] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    build().then(
      (value) => alive && setLink(value),
      () => alive && setLink(null),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return link
}
