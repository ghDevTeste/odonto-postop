// Servidor de produção: API dos pacientes + arquivos do build (dist/).
// Uso: npm run build && npm start
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApi } from './api.ts'
import { openJsonDb } from './db.ts'
import { initialData } from './seed.ts'

const root = resolve(fileURLToPath(import.meta.url), '../..')
const dist = join(root, 'dist')
const dbPath = process.env.DB_PATH ?? join(root, 'server/data/db.json')
const port = Number(process.env.PORT ?? 3001)

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

const api = createApi({
  // Banco novo começa vazio; DEMO_DATA=true cria as contas de demonstração.
  db: openJsonDb(dbPath, initialData(process.env.DEMO_DATA === 'true')),
  // Restaurar a demonstração apaga o banco: só com ALLOW_DEMO_RESET=true.
  allowReset: process.env.ALLOW_DEMO_RESET === 'true',
})

async function serveStatic(pathname: string, res: import('node:http').ServerResponse) {
  const file = normalize(join(dist, decodeURIComponent(pathname)))
  const isFile = file.startsWith(dist) && (await stat(file).catch(() => null))?.isFile()
  // Rotas do app (/checkin, /dentista/...) caem no index.html
  const target = isFile ? file : join(dist, 'index.html')
  const immutable = target.includes(`${join('dist', 'assets')}`)
  res.writeHead(200, {
    'Content-Type': MIME[extname(target)] ?? 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  })
  createReadStream(target).pipe(res)
}

createServer(async (req, res) => {
  if (await api(req, res)) return
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  serveStatic(pathname, res).catch(() => {
    res.writeHead(500).end('Erro ao servir o arquivo. Rodou "npm run build"?')
  })
}).listen(port, () => {
  console.log(`OdontoPost-Op em http://localhost:${port}  (banco: ${dbPath})`)
})
