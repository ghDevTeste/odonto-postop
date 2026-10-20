// Função serverless da Vercel: a mesma API, com o banco JSON guardado no Upstash Redis.
// Empacotada por scripts/build-vercel.mjs em .vercel/output/functions/api.func.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Redis } from '@upstash/redis'
import { createApi } from './api.ts'
import { openRedisDb } from './db.ts'
import { initialData } from './seed.ts'

// Nomes criados pela integração Upstash da Vercel (KV_*) ou pelo console do Upstash (UPSTASH_*).
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN

function createHandler() {
  if (!url || !token) return null
  // Sem desserialização automática: o banco guarda e lê o JSON como texto.
  const redis = new Redis({ url, token, automaticDeserialization: false })
  return createApi({
    db: openRedisDb(
      {
        mget: (keys) => redis.mget<(string | null)[]>(...keys),
        eval: (script, keys, args) => redis.eval(script, keys, args),
      },
      process.env.DB_KEY ?? 'odontopostop:db',
      initialData(process.env.DEMO_DATA === 'true'),
    ),
    allowReset: process.env.ALLOW_DEMO_RESET === 'true',
  })
}

const api = createHandler()

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  // As rotas enviam /api/<caminho> para esta função como /api?__path=<caminho>.
  const incoming = new URL(req.url ?? '/', 'http://localhost')
  const path = incoming.searchParams.get('__path')
  if (path !== null) {
    incoming.searchParams.delete('__path')
    req.url = `/api/${path}${incoming.search}`
  }

  if (!api) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(
      JSON.stringify({
        error: 'Banco de dados não configurado: conecte o Upstash Redis ao projeto na Vercel e faça um novo deploy.',
      }),
    )
    return
  }
  if (!(await api(req, res))) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ error: 'Rota não encontrada' }))
  }
}
