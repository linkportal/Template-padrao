# Padrão comum — resumo

- **Um projeto Neon por projeto**: Postgres no Neon, cada projeto
  no seu próprio projeto Neon (kaiross, vfp, motos, Logzz), com sua
  própria tabela `Configurar` (chaves daquele projeto), o mesmo
  banco para local e nuvem. Nunca colocar banco de um projeto
  dentro do projeto Neon de outro.
  Cloudflare não hospeda Postgres; SQLite/D1 são bancos separados
  e foram descartados.
- **Mesmo código local e nuvem**: núcleo sem dependências roda no
  Node da máquina e no Cloudflare Worker (`api/servidor.cjs`).
- **Leitura pública, escrita Admin**: vitrine aberta; gravar só com
  `ADMIN_TOKEN`. Sem token cadastrado, escrita desligada.
- **Segredos**: `DATABASE_URL` e `ADMIN_TOKEN` como Secret do
  Worker, cadastrados pelo Renato na tela do Cloudflare; demais
  chaves criptografadas na tabela de configurações do banco.
  Chave nunca no código, nunca no chat, nunca em backup de código.
- **Chaves uma por vez**: cada uma com caixa, Salvar próprio,
  letra de referência e "Onde pegar"; tela mostra só
  configurada/não (`web/chaves.ts`).
- **Mensagens**: erro fixo, selecionável e copiável; sucesso some
  em 6 segundos (`web/mensagens.ts`).
- **Atualizar a versão**: um botão só, ativo só com diferença,
  comparação arquivo a arquivo por hash, conflito decidido pela
  pessoa, nunca sobrescrito em silêncio (`api/manifesto.cjs`).
- **Preço**: reais com 2 casas; desconto só com original maior
  (`web/preco.ts`).
- **Posição final 23/12/2026**: kaiross no projeto Neon kaiross,
  VFP05 copiado para o projeto vfp (banco vfp05), Motos03 no
  projeto motos (banco neondb, 44 tabelas). Virada dos secrets
  dos Workers pendente: os CLOUDFLARE_API_TOKEN das tabelas
  Configurar estavam inválidos; cadastro é na tela do Cloudflare
  ou com token novo atualizado na Configurar. Bancos antigos
  dentro do projeto kaiross ficam aposentados, sem apagar.
- **Admin de Configurações (padrão adotado 23/12/2026)**: todo
  projeto começa com site simples + Admin onde o Renato coloca as
  chaves (mesmo sigilosas), uma por vez, letra A–F, "Onde pegar",
  estado só configurada/não, valor nunca exibido. O sistema guarda
  na tabela `Configurar` do projeto Neon daquele projeto
  (criptografado AES-256-GCM com `CHAVE_INTERNA` do servidor) e usa
  internamente: botão "Aplicar nas plataformas" grava
  `DATABASE_URL`/`ADMIN_TOKEN` como secrets do Worker via API do
  Cloudflare, sem valor passar pelo chat ou cartão de aprovação.
  Peças: `api/configurar.cjs`, `web/admin-configuracoes.html`,
  modelo pronto em `template-projeto/`. Primeira vez sem token =
  modo inicial; depois que o ADMIN_TOKEN é salvo, a tela trava.
- **Projeto novo em um comando (24/12/2026)**: ao iniciar um projeto,
  Muse roda `node ferramentas/criar-projeto.cjs "Nome" [--repo
  dono/repo] [--url https://...] [--neon-projeto nome] [--pasta
  caminho]` (antes, `--dry-run` para conferir o plano e o cartão).
  A automação coleta/cria sozinha: o projeto Neon daquele projeto
  (existente ou novo via API, com `NEON_API_KEY` no ambiente; sem
  ela, pendência no cartão), a tabela `configurar` A–F vazia, o
  registro no VFP05 já com uma informação por coluna em `projetos`
  (nome limpo, banco_de_dados, deploy, espacos, segredos = resumo
  A–F sem valores, backups, estado) e os 4 objetos **Deploy,
  Conexao, Espacos e Segredos** ligados por `id_projeto` (Segredos
  só nome e "onde
  pegar", nenhum valor), a pasta local do `template-projeto/` e o
  `CARTAO-PROJETO.md` com as chaves A–F para o Renato preencher no
  Admin, uma por vez. Idempotente: rodar de novo não duplica nem
  sobrescreve pasta/valores existentes; nenhum valor de chave é
  impresso ou gravado no cartão.
