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

**Contas de demonstração** (criadas na primeira execução; a tela de login mostra atalhos em `npm run dev`):

- Cirurgião: `roberto@clinica.demo` / `demo1234`
- Paciente: telefone `11987654321`, código `123456` (outros em `src/data/demoAccounts.ts`)

### Segurança

- Senhas e códigos guardados só como hash (scrypt); sessões em cookie `HttpOnly` com apenas o hash do token no banco.
- Bloqueio de 15 min após 8 tentativas de login erradas (por IP + login).
- Toda escrita exige o cabeçalho `X-OdontoPostOp` (proteção contra CSRF).
- Gerar um novo código de acesso encerra as sessões abertas do paciente.
- Em produção use HTTPS (o cookie recebe `Secure` atrás de proxy com `X-Forwarded-Proto: https`).

## Banco de dados (JSON)

Fica em `server/data/db.json` (coleções `surgeons`, `patients`, `sessions`), criado automaticamente com os dados de demonstração. Um banco no formato antigo (sem contas) é salvo como `.bak` e recriado. Para usar outro arquivo, defina `DB_PATH`.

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
npm start          # produção: API + build (porta 3001 ou PORT)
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
  index.ts                servidor de produção
  api.ts · db.ts          rotas da API e banco JSON
  auth.ts                 hash, sessões, cookies e limite de tentativas
  validate.ts · seed.ts   validação e dados de demonstração
```

## Usar no celular em tela cheia

O app é um PWA: depois de instalado, abre pelo ícone **PostOp** em tela cheia, sem a barra do navegador.

- **Android (Chrome):** toque no botão de download no topo do app (ou menu ⋮ → *Instalar app*).
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*. O botão no topo mostra o passo a passo.

A instalação exige **HTTPS**, então publique o app (veja Deploy). `npm run dev:celular` expõe o servidor na rede local para testar o layout pelo celular, mas por HTTP o navegador não instala como app.

## Deploy

Como há um banco em arquivo, publique em um host que rode Node com disco persistente (VPS, Render, Railway, Fly.io…), atrás de HTTPS: `npm ci && npm run build && npm start`. Hospedagens só de arquivos estáticos (Vercel/Netlify) não servem para a API.

> As regras de triagem são um apoio à comunicação com a equipe clínica e não substituem avaliação profissional.
