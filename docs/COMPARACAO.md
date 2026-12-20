# Comparação com os módulos que já existiam em _Template-padrão

Conferido em 20/12/2026, arquivo a arquivo, antes de adotar qualquer
atualização. Regra: o que já funciona na máquina do Renato é
reaproveitado; o template só complementa.

## PM2 (pm2-template/ecosystem.config.js)

- **Existente:** placeholders `{{PROJECT_NAME}}`, `{{PROJECT_PATH}}`,
  `{{PORT}}`, script `server.js`, `max_memory_restart: 256M`, logs
  `logs/error.log` e `logs/out.log` com data formatada.
- **Template:** nome fixo, `npm run preview` (projeto Vite sem
  server.js), 512M, porta pela variável `PORT`.
- **Decisão:** manter os placeholders do existente — um template de
  verdade é copiado e preenchido. Para projeto com `server.js`
  (Kaiross, Motos02) usar o existente; para projeto Vite, trocar
  script/args por `npm` + `run preview`.

## Watchdog (watchdog/watchdog.js)

- **Existente:** monitora VÁRIOS projetos de uma vez, lendo
  `projects.json` (nome → porta), verifica a cada 30s se a porta está
  escutando (`netstat`), reinicia pelo PM2 e, se não der, cria o
  `ecosystem.config.js` e inicia. Log central.
- **Template:** monitora UM app, testando `GET /api/health` a cada 60s
  (pega também o caso "porta aberta mas app travado").
- **Decisão:** o existente é o padrão para a máquina (vários projetos:
  Motos02 na 3050, Kaiross na 3400...). O teste de `/api/health` do
  template entra como complemento futuro no watchdog central.

## Auto-start (auto-start/)

- **Existente:** VBS escondido (`start-server.vbs`) que cria processo
  separado do terminal — não morre ao fechar terminal/OpenCode — mais
  `setup.bat` que pede caminho e nome do projeto.
- **Template:** tarefa agendada no logon + regra de firewall.
- **Decisão:** os dois se complementam. VBS para subir escondido no
  dia a dia; tarefa agendada + firewall quando o projeto precisa
  responder na rede local (ex.: 192.168.15.10:3400).

## Framework (framework/)

- **Existente:** utilitários de operação — `start.vbs`, `start.bat`,
  `stop.bat`, `status.bat` (portas ativas), com placeholder `{{PATH}}`.
- **Template:** framework de objetos da aplicação em
  `src/framework/` (Projeto, Conexao, Tabela, Relacao, Grid, Tela,
  Abas, Impressao, controles).
- **Decisão:** são camadas diferentes e ficam as duas: operação na
  pasta `framework/`, objetos da tela em `src/framework/`.
