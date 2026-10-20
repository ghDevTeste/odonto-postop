/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { createApi } from './server/api.ts'
import { openJsonDb } from './server/db.ts'
import { createSeed } from './server/seed.ts'

/** Monta a API do banco JSON nos servidores de dev e preview do Vite. */
function jsonApi(): Plugin {
  const dbPath = fileURLToPath(new URL('./server/data/db.json', import.meta.url))
  const middleware = (): Connect.NextHandleFunction => {
    const api = createApi({ db: openJsonDb(dbPath, createSeed), allowReset: true })
    return (req, res, next) => {
      api(req, res).then((handled) => handled || next(), next)
    }
  }
  return {
    name: 'json-api',
    configureServer: (server) => void server.middlewares.use(middleware()),
    configurePreviewServer: (server) => void server.middlewares.use(middleware()),
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), jsonApi()],
  server: {
    // Não recarregar a página quando o banco for gravado
    watch: { ignored: ['**/server/data/**'] },
  },
  test: {
    environment: 'node',
  },
})
