// Service worker: permite instalar o app e abri-lo mesmo sem internet.
// Funciona em qualquer subcaminho (GitHub Pages): tudo é relativo ao escopo do service worker.
const CACHE = 'odontopostop-v3'
const SCOPE = self.registration.scope
const HOME = SCOPE
const PRECACHE = ['', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png'].map((p) => SCOPE + p)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** Rede primeiro (para pegar atualizações) e, sem internet, a última cópia guardada. */
function networkFirst(request, key = request) {
  return fetch(request)
    .then((response) => {
      if (response.ok) {
        const copy = response.clone()
        caches.open(CACHE).then((cache) => cache.put(key, copy))
      }
      return response
    })
    .catch(() => caches.match(key))
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  // Páginas: sempre a versão mais nova; offline cai na cópia da página inicial.
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, HOME))
    return
  }

  // O db.json é o banco de dados do site: nunca pode ficar desatualizado se houver internet.
  if (url.pathname.endsWith('/db.json')) {
    event.respondWith(networkFirst(request))
    return
  }

  // Arquivos estáticos: responde do cache e atualiza em segundo plano.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
      return cached ?? network
    }),
  )
})
