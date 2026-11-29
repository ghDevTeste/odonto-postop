// Gera public/db.json com os dados de demonstração:  npm run gen:db
// Com --empty gera um banco vazio (o primeiro cirurgião cria a conta em #/cadastro).
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { emptyDb } from '../src/lib/dbTypes.ts'
import { createSeed } from '../src/lib/seed.ts'

const out = fileURLToPath(new URL('../public/db.json', import.meta.url))
const data = process.argv.includes('--empty') ? emptyDb() : await createSeed()

await mkdir(fileURLToPath(new URL('../public', import.meta.url)), { recursive: true })
await writeFile(out, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`${out} gerado (${data.surgeons.length} cirurgião(ões), ${data.patients.length} paciente(s)).`)
