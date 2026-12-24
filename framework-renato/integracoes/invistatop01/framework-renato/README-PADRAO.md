# InvistaTop01 no padrao Renato — Admin de Configuracoes

Encaixe feito em 2026-12-23, sem quebrar o que esta no ar (Worker invistatop01 estatico + GitHub Pages).
Nada do site atual foi alterado: so entraram arquivos novos
(`admin-configuracoes.html` na raiz e esta pasta `framework-renato/`),
mais o encaixe local descrito abaixo.

## O que ja esta pronto

- Tabela `configurar` criada no projeto Neon **invista-top** (estrutura
  padrao: `chave`, `valor`, `atualizado_em`), com os 6 itens A-F so
  com os nomes, sem nenhum valor:
  A) ADMIN_TOKEN  B) DATABASE_URL  C) NEON_API_KEY
  D) CLOUDFLARE_API_TOKEN  E) CLOUDFLARE_ACCOUNT_ID  F) PASTA_BACKUP
- Tela `admin-configuracoes.html` (raiz do repo): chaves uma por vez,
  cada uma com seu Salvar e "Onde pegar", mostra so
  configurada/nao configurada, valor nunca aparece de volta, erro
  fixo e copiavel, botao **Aplicar nas plataformas**.
- API `framework-renato/api/worker.js`: Worker `invistatop01-api` com
  `/api/configurar` (GET estados, POST uma chave, POST aplicar).
  Copias do framework em `framework-renato/api/configurar.cjs` e
  `neon.cjs` (fonte: repo Template-padrao, pasta framework-renato).
- Backend local ligado: `backend/routes/configurar.js` montada em
  `/api/configurar` no `backend/server.js` (2 linhas). Rodando o
  backend como sempre (`node backend/server.js`, com `DATABASE_URL`
  no `.env` dele), a tela abre em
  http://localhost:3000/admin-configuracoes.html ja funcionando.
  O Worker estatico atual e o GitHub Pages nao foram tocados; a API
  na nuvem sera o Worker novo `invistatop01-api`.

## Passo de publicacao que falta (1 vez)

A tela precisa da API no ar. O Worker ainda nao foi publicado porque
os tokens Cloudflare guardados estavam invalidos. Com um token
valido (permissao Workers Scripts: Edit), publica assim:

1. `npx wrangler deploy -c framework-renato/wrangler.toml`
   (cria o Worker `invistatop01-api`; nao mexe no site atual)
2. Cadastrar os 3 secrets iniciais do Worker (uma vez so, na tela do
   Cloudflare ou por comando): `DATABASE_URL` (endereco do banco
   Neon invista-top), `ADMIN_TOKEN` (o token que voce inventar) e
   `CHAVE_INTERNA` (outro texto forte, so p/ criptografar).
3. Abrir a tela apontando p/ a API:
   `admin-configuracoes.html?api=https://invistatop01-api.linkportal.workers.dev`
   (ela guarda o endereco; das proximas vezes abre direto).
4. Preencher as chaves A-F, uma por vez, e clicar
   **Aplicar nas plataformas** — dai em diante o sistema grava os
   segredos no Cloudflare sozinho, sem clique manual la.

Chave nunca vai para o chat nem para o codigo. Valor guardado
criptografado (AES-256-GCM) na tabela Configurar deste projeto.
