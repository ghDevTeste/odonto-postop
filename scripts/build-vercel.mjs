// Gera a saída da Vercel (Build Output API v3) a partir do build do Vite:
//   .vercel/output/static            → arquivos do app (dist/)
//   .vercel/output/functions/api.func → API empacotada (server/vercel.ts)
//   .vercel/output/config.json        → rotas: /api → função, demais → index.html
// Uso: npm run build:vercel (comando de build configurado no vercel.json).
import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = `${root}.vercel/output`
const fn = `${out}/functions/api.func`

if (!existsSync(`${root}dist/index.html`)) throw new Error('dist/ não encontrado: rode "npm run build" antes.')

rmSync(out, { recursive: true, force: true })
mkdirSync(fn, { recursive: true })

cpSync(`${root}dist`, `${out}/static`, { recursive: true })

await build({
  entryPoints: [`${root}server/vercel.ts`],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  // Algumas dependências usam require(); em ESM ele precisa ser recriado.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: 'warning',
})

writeFileSync(
  `${fn}/.vc-config.json`,
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 10 }, null, 2),
)

writeFileSync(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        // Arquivos com hash no nome podem ficar em cache para sempre.
        { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
        // O service worker precisa ser revalidado para o app atualizar.
        { src: '^/sw\\.js$', headers: { 'cache-control': 'no-cache' }, continue: true },
        { src: '^/api/(.*)$', dest: '/api?__path=$1' },
        { handle: 'filesystem' },
        // Rotas do app (/entrar, /dentista/...) são resolvidas no navegador.
        { src: '^/(.*)$', dest: '/index.html' },
      ],
    },
    null,
    2,
  ),
)

console.log('Saída da Vercel gerada em .vercel/output')
