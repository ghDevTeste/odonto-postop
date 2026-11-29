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

O app é 100% estático e roda no **GitHub Pages**. O banco de dados é **um único arquivo JSON**:

- `public/db.json` é publicado junto com o site e é o **ponto de partida** (cirurgiões, pacientes, rotinas, códigos de acesso).
- Tudo que muda no uso (contas novas, check-ins, doses, pacientes cadastrados) é gravado no **`localStorage` do aparelho**.
- Quando o site publica um `db.json` novo (campo `revision` diferente), o app o **mescla** ao que já existe no aparelho: cadastros novos entram, o cadastro mais recente vence e os check-ins/doses locais são mantidos.

> **Importante:** como não há servidor, os dados **não são compartilhados em tempo real** entre aparelhos. O check-in feito no celular do paciente fica nesse celular (o paciente o envia à clínica pelo WhatsApp, botão na tela de resultado; em caso VERMELHO há também o botão de ligar).

### Fluxo para cadastrar um paciente

1. O cirurgião entra no app, cadastra o paciente e copia a mensagem de WhatsApp com o código de acesso.
2. Em **Dados e publicação** (barra lateral no computador; ícone de banco de dados no cabeçalho do celular), toque em **Salvar arquivo de dados** (ou **Enviar o arquivo**, que compartilha pelo WhatsApp/e-mail) e entregue o arquivo a quem cuida do repositório, que deve substituir `public/db.json` no repositório (commit + push). O GitHub Actions publica o site.
3. O paciente abre o link, entra com telefone + código e o cadastro dele é carregado do `db.json` publicado.

Na mesma janela, **Recuperar uma cópia de segurança** (substitui os dados deste aparelho pelo arquivo) e **Desfazer alterações deste aparelho** (volta ao `db.json` publicado). Pacientes excluídos ficam registrados no campo `deleted` do arquivo para não reaparecerem. Se o login do paciente falhar, o app confere o `db.json` publicado de novo antes de recusar.

### Segurança e privacidade (leia antes de usar com pacientes reais)

- O `db.json` é um arquivo **público** (se o repositório/site for público). Nele ficam nomes, telefones, procedimentos e check-ins. Para dados reais de pacientes use um repositório **privado** com Pages privado (plano pago) ou outro host com acesso restrito, e avalie a LGPD.
- As **anotações internas** (`notes`) não são exibidas ao paciente, mas estão gravadas no `db.json` público e no armazenamento do aparelho dele. Não escreva nada sensível nelas.
- O login (senha do cirurgião / código de 6 dígitos do paciente) é conferido **no navegador** contra hashes PBKDF2 do `db.json`. Ele separa as telas, mas **não é uma barreira de segurança**: quem baixar o arquivo pode tentar adivinhar os códigos offline (6 dígitos são fáceis de quebrar).
- Por isso o `public/db.json` do repositório contém apenas dados de **demonstração**. Para começar vazio: `npm run gen:db:vazio` (o primeiro cirurgião cria a conta em `#/cadastro`).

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
