# OdontoPost-Op

Web app de acompanhamento pós-cirúrgico odontológico (React + TypeScript + Vite + Tailwind CSS), com duas versões separadas por conta.

## Contas

| | Paciente | Cirurgião |
| --- | --- | --- |
| **Entra com** | telefone + código de acesso de 6 dígitos | e-mail + senha |
| **Como obtém acesso** | o cirurgião gera o código ao cadastrar o paciente e envia pelo WhatsApp (link já com o telefone preenchido) | cria a própria conta em `/cadastro` |
| **Vê** | apenas o próprio acompanhamento: dia de recuperação, cuidados do dia, check-in com triagem, remédios com lembretes, fotos e contato do cirurgião | apenas os próprios pacientes: painel por gravidade, check-ins, cadastro e rotina pós-cirúrgica (medicações, cuidados por fase, duração e retorno) |
| **Rotas** | `/`, `/checkin`, `/fotos`, `/remedios` | `/dentista/...` |

Cada conta é redirecionada para a sua área; a outra fica inacessível (no app e na API). Anotações internas do cirurgião nunca são enviadas ao paciente.

**Contas de demonstração** (criadas em `npm run dev`, onde a tela de login mostra atalhos; em produção só com `DEMO_DATA=true`):

- Cirurgião: `roberto@clinica.demo` / `demo1234`
- Paciente: telefone `11987654321`, código `123456` (outros em `src/data/demoAccounts.ts`)

### Segurança

- Senhas e códigos guardados só como hash (scrypt); sessões em cookie `HttpOnly` com apenas o hash do token no banco.
- Bloqueio de 15 min após 8 tentativas de login erradas (por IP + login).
- Toda escrita exige o cabeçalho `X-OdontoPostOp` (proteção contra CSRF).
- Gerar um novo código de acesso encerra as sessões abertas do paciente.
- Em produção use HTTPS (o cookie recebe `Secure` atrás de proxy com `X-Forwarded-Proto: https`).

## Banco de dados (JSON)

Um único documento JSON (coleções `surgeons`, `patients`, `sessions`). Localmente fica em `server/data/db.json` (outro arquivo: `DB_PATH`); na Vercel, numa chave do Upstash Redis, com gravação atômica que evita perder alterações simultâneas. Em `npm run dev` ele é criado com os dados de demonstração. Um banco local no formato antigo (sem contas) é salvo como `.bak` e recriado.

| Método | Rota | Conta | Uso |
| --- | --- | --- | --- |
| GET | `/api/auth/me` | qualquer | sessão atual |
| POST | `/api/auth/login` | — | `{ role: 'cirurgiao', email, password }` ou `{ role: 'paciente', phone, code }` |
| POST | `/api/auth/register` | — | cria conta de cirurgião |
| POST | `/api/auth/logout` | qualquer | encerra a sessão |
| GET / POST | `/api/patients` | cirurgião | lista / cadastra (a resposta traz o código de acesso) |
| GET / PUT / DELETE | `/api/patients/:id` | cirurgião | consulta, edita ou exclui |
| POST | `/api/patients/:id/access-code` | cirurgião | gera novo código de acesso |
| GET | `/api/me/patient` | paciente | próprio cadastro e rotina |
| POST | `/api/me/checkins` | paciente | envia check-in (triagem calculada no servidor) |
| POST / DELETE | `/api/me/meds/:medId/doses` | paciente | registra / desfaz dose |
| POST | `/api/reset` | cirurgião | restaura a demonstração (só em `npm run dev` ou com `ALLOW_DEMO_RESET=true`) |

As gravações são atômicas e enfileiradas. As fotos da cicatrização ficam apenas no aparelho do paciente.

## Comandos

```bash
npm install
npm run dev        # desenvolvimento (já inclui a API)
npm test           # testes (triagem e medicação)
npm run lint       # oxlint
npm run build      # checagem de tipos + build de produção em dist/
npm start          # produção em servidor Node próprio (porta 3001 ou PORT)
npm run build:vercel  # build para a Vercel (usado automaticamente pelo vercel.json)
```

## Estrutura

```
src/
  App.tsx                 rotas e proteção por tipo de conta
  components/Areas.tsx    áreas do paciente e do cirurgião (guards + layouts)
  components/             Layout, PatientEditor, MedicationCard, AuthCard, ui
  pages/                  Login, Register · Home, CheckIn, Photos, Medications · Dentist, PatientDetail, PatientForm
  store/                  AuthStore, PatientStore, SurgeonStore
  data/protocols.ts       medicações pré-definidas e rotinas da demonstração
  lib/triage.ts           regras de triagem (com testes)
  lib/medication.ts       cálculo de próxima dose/atraso (com testes)
server/
  index.ts                servidor Node próprio (npm start)
  vercel.ts               função serverless da Vercel (banco no Upstash Redis)
  api.ts · db.ts          rotas da API e banco JSON (arquivo ou Redis)
  auth.ts                 hash, sessões, cookies e limite de tentativas
  validate.ts · seed.ts   validação e dados de demonstração
```

## Usar no celular em tela cheia

O app é um PWA: depois de instalado, abre pelo ícone **PostOp** em tela cheia, sem a barra do navegador.

- **Android (Chrome):** toque no botão de download no topo do app (ou menu ⋮ → *Instalar app*).
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*. O botão no topo mostra o passo a passo.

A instalação exige **HTTPS**, então publique o app (veja Deploy). `npm run dev:celular` expõe o servidor na rede local para testar o layout pelo celular, mas por HTTP o navegador não instala como app.

## Deploy

Em produção o banco começa **vazio**: o primeiro cirurgião cria a conta em `/cadastro`. Para ter as contas de demonstração, defina `DEMO_DATA=true` (não use com pacientes reais: as senhas da demo são públicas).

### Vercel

O `vercel.json` já configura tudo: o build (`npm run build:vercel`) gera a saída da Vercel com os arquivos do app, a API como função serverless e o redirecionamento das rotas. Como a Vercel não tem disco permanente, o documento JSON fica no **Upstash Redis**:

1. No projeto da Vercel: **Storage → Create Database → Upstash for Redis** (plano gratuito) e conecte ao projeto. Isso cria as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN`.
2. Faça um novo deploy (**Deployments → Redeploy**), pois as variáveis só valem para deploys feitos depois de criadas.
3. Acesse `/cadastro` e crie a conta de cirurgião.

Se o Redis não estiver conectado, o login mostra "Banco de dados não configurado". Também funcionam as variáveis `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` de um banco criado direto no console do Upstash.

### Servidor Node próprio

Em um host com disco persistente (VPS, Render, Railway, Fly.io…), atrás de HTTPS: `npm ci && npm run build && npm start`. O banco fica em `server/data/db.json`.

> As regras de triagem são um apoio à comunicação com a equipe clínica e não substituem avaliação profissional.
