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
- **Projeto novo em um comando, completo (24/12/2026)**: ao iniciar
  um projeto, Muse roda `node ferramentas/criar-projeto.cjs "Nome"`
  (antes, `--dry-run` para conferir o plano). Pelas conexões
  autorizadas (Neon/GitHub/Cloudflare pelo conector), a automação:
  cria/localiza o projeto Neon próprio e o banco; preenche a
  `configurar` A–F (A gerado, B banco novo, C/D/E copiados da
  configurar padrão — motos/vfp — só se válidos, D inválido não copia
  e não trava, F padrão; segredos criptografados AES-256-GCM, chave
  derivada da `DATABASE_URL` quando não há `CHAVE_INTERNA`); cria a
  pasta do `template-projeto/` com framework embutido e o repo
  GitHub; publica o Worker inicial com secrets aplicados sem expor
  valor e confere health/Admin; registra no VFP05 o projeto (uma
  informação por coluna) e os 4 objetos **Deploy, Conexao, Espacos e
  Segredos** (só nome/estado, nenhum valor). Idempotente.
  `--aposentar` marca aposentado e desliga a rota sem apagar dados.
- **Projeto novo nasce completo, sem cartão (24/12/2026, reforço do
  Renato)**: nada de cartão de pendências. O Renato desenha; o Muse
  configura direto pelas conexões autorizadas — Deploy, Conexao,
  Espacos e Segredos — gerando/copiando o que for válido (token do
  Admin, connection string do Neon daquele projeto, chaves da conta
  já válidas), gravando na tabela `configurar` daquele projeto e
  publicando/aplicando os segredos nas plataformas, sem nenhum valor
  passar pelo chat, por cartão de aprovação ou pela tela (só estado
  configurada/não). Só para se for tecnicamente impossível sem um
  segredo que só o Renato tem — e aí entrega todo o resto pronto e
  diz em uma frase qual é o clique dele. Vale também para completar
  projeto existente: preencher o que falta direto, não devolver
  lista de pendências para ele resolver.
- **Escritas em lote, mínimo de cartões (24/12/2026)**: nada picado.
  Toda publicação é uma escrita só por destino: GitHub = um push
  único com todos os arquivos; Cloudflare = uma publicação única por
  Worker (código + secrets + rota na mesma chamada do conector);
  configurar A–F = um upsert em lote; framework no Template-padrao =
  um snapshot único. Agrupar tudo antes de pedir aprovação: o Renato
  não recebe cartão repetido para pedaços da mesma entrega.
