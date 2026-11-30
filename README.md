# OdontoPost-Op

Web app de acompanhamento pós-cirúrgico odontológico (React + TypeScript + Vite + Tailwind CSS), estático e hospedado no GitHub Pages, com um JSON como banco de dados, com duas versões separadas por conta.

## Contas

| | Paciente | Cirurgião |
| --- | --- | --- |
| **Entra com** | telefone + código de acesso de 6 dígitos | e-mail + senha |
| **Como obtém acesso** | o cirurgião gera o código ao cadastrar o paciente e envia pelo WhatsApp (link já com o telefone preenchido) | cria a própria conta em `#/cadastro` |
| **Vê** | apenas o próprio acompanhamento: dia de recuperação, cuidados do dia, check-in com triagem, remédios com lembretes, fotos e contato do cirurgião | apenas os próprios pacientes: painel por gravidade, check-ins, cadastro e rotina pós-cirúrgica (medicações, cuidados por fase, duração e retorno) |
| **Rotas** | `#/`, `#/checkin`, `#/fotos`, `#/remedios` | `#/dentista/...` |

Cada conta é redirecionada para a sua área; a outra fica inacessível. As anotações internas do cirurgião não aparecem no app do paciente (mas ficam no `db.json`, que é público: veja Segurança).

**Contas de demonstração** (estão no `public/db.json` gerado por `npm run gen:db`; em `npm run dev` a tela de login mostra atalhos):

- Cirurgião: `roberto@clinica.demo` / `demo1234`
- Paciente: telefone `11987654321`, código `123456` (outros em `src/data/demoAccounts.ts`)

## Como funciona (sem backend)

O app é 100% estático e roda no **GitHub Pages**. Não há servidor: os dados ficam no **`localStorage` de cada aparelho** e são **compartilhados por links** que cirurgião e paciente trocam pelo WhatsApp (ou e-mail).

| Quem envia | O que leva o link | Quem recebe | O que acontece |
| --- | --- | --- | --- |
| Cirurgião | cadastro + rotina do paciente (sem as anotações internas) e o hash do código de acesso | Paciente | toca no link, o cadastro entra no app dele e ele digita o código |
| Paciente | check-ins e doses registrados | Cirurgião | toca no link (ou cola a mensagem em **Receber check-in**), o app junta ao paciente e recalcula a triagem |

- **Novo paciente:** ao cadastrar, o app mostra o código de acesso e a mensagem de WhatsApp com o link. Para mandar mudanças de rotina, use **Enviar atualização** na ficha do paciente.
- **Check-in:** a tela de resultado envia o relatório pelo WhatsApp com o link do app; em caso VERMELHO há também o botão de ligar. O botão "Falar com o dentista" da tela inicial também leva o acompanhamento.
- Receber o mesmo link duas vezes não duplica nada; check-ins e doses de qualquer um dos lados são mantidos.
- O link vai no endereço (`#/receber?d=...`), com o conteúdo comprimido (≈1–3 mil caracteres). Se o WhatsApp abrir o link em outro navegador (ex.: cirurgião com o app instalado no iPhone), copie a mensagem e cole em **Receber check-in**.
- **Cópia de segurança** (menu lateral / ícone de banco de dados no celular): salva todos os dados do aparelho em um arquivo, recupera uma cópia ou apaga os dados do aparelho.

### `public/db.json` (ponto de partida opcional)

O `public/db.json` publicado com o site é um ponto de partida: no primeiro uso o app o carrega, e quando uma nova versão é publicada (campo `revision`) ele é **mesclado** aos dados do aparelho (cadastros novos entram, o mais recente vence, check-ins e doses locais são mantidos; `deleted` impede pacientes excluídos de voltarem). Hoje ele só tem dados de **demonstração**; para começar vazio use `npm run gen:db:vazio`. Para distribuir cadastros em lote, o arquivo salvo em **Cópia de segurança** pode substituir `public/db.json` (commit + push; o GitHub Actions publica).

### Limites

- Não é tempo real: cada lado só vê o que o outro enviou por link.
- As anotações internas do cirurgião ficam só no aparelho dele (não vão nos links), mas entram na cópia de segurança e no `db.json` se você o publicar.

### Segurança e privacidade (leia antes de usar com pacientes reais)

- O link carrega dados de saúde do paciente. Quem tiver o link (ou a mensagem) consegue ler o conteúdo: envie só ao próprio paciente/cirurgião. Se publicar um `db.json` com pacientes reais em repositório público, ele fica aberto a qualquer pessoa; use repositório **privado** e avalie a LGPD.
- O login (senha do cirurgião / código de 6 dígitos) é conferido **no navegador** contra hashes PBKDF2. Ele separa as telas, mas **não é uma barreira de segurança**: quem tiver o hash (por link ou arquivo) pode tentar adivinhar códigos offline (6 dígitos são fáceis de quebrar).
- A triagem de um check-in recebido é recalculada no aparelho do cirurgião, mas o conteúdo em si vem do paciente.

## Comandos

```bash
npm install
npm run dev          # desenvolvimento
npm test             # testes (triagem, medicação e banco JSON)
npm run lint         # oxlint
npm run build        # checagem de tipos + build de produção em dist/
npm run gen:db       # regenera public/db.json com os dados de demonstração
npm run gen:db:vazio # public/db.json vazio
```

## Estrutura

```
src/
  App.tsx                 rotas (HashRouter) e proteção por tipo de conta
  components/Areas.tsx    áreas do paciente e do cirurgião (guards + layouts)
  components/             Layout, PatientEditor, MedicationCard, AuthCard, ui
  pages/                  Login, Register · Home, CheckIn, Photos, Medications · Dentist, PatientDetail, PatientForm
  store/                  AuthStore, PatientStore, SurgeonStore
  data/protocols.ts       medicações pré-definidas e rotinas da demonstração
  lib/db.ts               banco JSON: db.json publicado + localStorage, mesclagem, exportar/importar
  lib/share.ts            links de compartilhamento (cadastro → paciente, check-in → cirurgião)
  lib/api.ts              regras de negócio (login, pacientes, check-ins, doses) sobre o banco
  lib/crypto.ts           hash PBKDF2 de senhas e códigos (Web Crypto)
  lib/validate.ts         validação dos formulários
  lib/seed.ts             dados de demonstração (usado por scripts/gen-db.ts)
  lib/triage.ts           regras de triagem (com testes)
  lib/medication.ts       cálculo de próxima dose/atraso (com testes)
public/db.json            o banco de dados inicial
scripts/gen-db.ts         gera o public/db.json
.github/workflows/deploy.yml  build e publicação no GitHub Pages
```

## Usar no celular em tela cheia

O app é um PWA: depois de instalado, abre pelo ícone **PostOp** em tela cheia, sem a barra do navegador.

- **Android (Chrome):** toque no botão de download no topo do app (ou menu ⋮ → *Instalar app*).
- **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*. O botão no topo mostra o passo a passo.

A instalação exige **HTTPS**, então publique o app (veja Deploy). `npm run dev:celular` expõe o servidor na rede local para testar o layout pelo celular, mas por HTTP o navegador não instala como app.

## Deploy no GitHub Pages

1. No repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Faça push na branch `main`: o workflow `.github/workflows/deploy.yml` roda os testes, gera o build e publica.
3. O app fica em `https://<usuario>.github.io/<repositorio>/`. As rotas usam `#` (ex.: `/#/entrar`) para funcionar em qualquer endereço do Pages.

Para publicar dados novos (pacientes cadastrados), substitua `public/db.json` e faça push (veja o fluxo acima).

> As regras de triagem são um apoio à comunicação com a equipe clínica e não substituem avaliação profissional.
