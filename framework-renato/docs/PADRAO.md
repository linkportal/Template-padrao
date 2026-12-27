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


## Publicar: local, Cloudflare ou GitHub (absorvido do VFP04, 2026-12-24)

Todo projeto tem três opções de publicação lado a lado no objeto Deploy:

- **local** — na máquina do Renato: porta própria, `start.bat`,
  `iniciar-pm2.bat`, `ecosystem.config.js` (PM2, autorestart, `pm2 save`
  para o logon) e watchdog conferindo `/api/health` a cada 30s.
  Gerado por `Deploy.gerarLocal` / rota `GET /api/projetos/:id/publicar-opcoes`.
- **cloudflare** — Worker/Pages, segredos aplicados internamente.
- **github** — repositório registrado em Espaços.

Mesma base Neon e mesmo código nos três; muda só onde roda.

## Prompt original, sem sessões (absorvido do VFP04)

Não guardar sessões de cada projeto. Guardar só o **prompt original**
(`projetos.prompt_original`), atualizado a cada revisão
(`prompt_revisao` sobe a cada mudança). Tela guarda `prompt_tela`;
objeto guarda `prompt_objeto`.

## Nomes com número da versão (27/12/2026)

Pedido do Renato: manter a versão anterior funcionando enquanto a
nova é estudada e absorve a tecnologia da anterior. Por isso o
número da versão faz parte do nome em tudo:

- **Código (GitHub)**: repo ou pasta `nomeNN` (dinka01, dinka02,
  logzz01, logzz02, kaiross01, motos03, vfp05).
- **Banco (Neon)**: um projeto Neon por versão, nome `nomeNN`,
  banco `nomeNN`, com sua própria `configurar` A–F.
- **Hospedagem (Cloudflare)**: Worker `nomeNN` servindo site+API
  no mesmo endereço (`nomeNN.linkportal.workers.dev`, rotas
  `/api/*` para a API). Sem sufixo `-api`: ele existia porque o
  site ficava em outro lugar (GitHub Pages/Wix) e o Worker era só
  a API; com site+API juntos o sufixo só confunde e parece site
  fora do ar (raiz respondendo JSON).
- **Compatibilidade**: Worker antigo `nomeNN-api` não é apagado nem
  renomeado de repente; ele continua respondendo (ou redireciona
  para `nomeNN`) até nenhum link depender dele. Renomear quebrando
  link salvo é proibido.
- Versão nova nasce ao lado da anterior (pasta, banco e Worker
  próprios); a anterior só sai do ar por ordem expressa, depois de
  a nova absorver o que ela tinha.

## API genérica reutilizável (27/12/2026)

Todo projeto usa a mesma API do framework (`api/generica.cjs`,
`criarApiGenerica(config)`; site+API juntos com
`criarManipuladorSite(config)`; Worker gerado por
`api/servidor.cjs` `montarWorker(config)`). Nada de rota solta por
tela nem Worker `-api` separado: o Worker `nomeNN` serve o site e
`/api/*` no mesmo endereço, direto no Neon daquele projeto.

- `GET /api/health` e `GET /api/versao` — `{servico, versao, ...}`.
- `GET|POST /api/dados/:tabela` — leitura pública só das tabelas em
  `publicas`; escrita só com token Admin; `configurar`/`configuracoes`
  sempre 403; campos desconhecidos caem em `dados` JSONB.
- `GET /api/configurar` — **só estado A–F** (configurada/não), sem
  valor, e por isso abre **sem token** (modo `estado`): a tela mostra
  o que já está salvo na `configurar` em vez de pedir tudo de novo.
  `POST /api/configurar` (salvar uma por vez) e
  `POST /api/configurar/aplicar` exigem o token Admin (letra A),
  salvo o modo inicial, quando ainda não existe token.
- **Objetos com métodos próprios** (Visual FoxPro/dBASE): o projeto
  registra `objetos: { Nome: { metodo: fn | {publico, descricao,
  executar} } }` e cada método é chamado por
  `GET|POST /api/objeto/:nome/:metodo` (corpo JSON ou query =
  argumentos; resposta `{ok, objeto, metodo, resultado}`).
  `GET /api/objetos` lista o registro. Método sem `publico:true`
  exige token Admin. O método recebe `{env, req, args, admin,
  sql(query, params)}` — é ele quem fala com o banco, sem a tela
  montar SQL nem rota nova. No Worker gerado os objetos entram como
  código em `config.objetosCodigo` (função não vai em JSON);
  localmente vale `config.objetos`.
- Primeiro projeto migrado: **Logzz02 0.2.0** (27/12/2026) —
  Worker `logzz02` com site+API direta no Neon Logzz, objetos
  `Produtos.listar` (público) e `Vendas.resumo` (Admin);
  `logzz02-api` absorvido (só redireciona para `logzz02`, ver
  README do Logzz02). Testes: `test/teste-api-generica.cjs`.

## Olhinho, acesso direto e interruptor de produção (27/12/2026)

Pedido do Renato, padrão para **todos os projetos**:

1. **Olhinho em todo campo de senha** (login, token Admin, chave
   A–F, credencial): botão de olho ao lado mostra/oculta o que foi
   digitado/colado na caixa. Componente reutilizável
   `web/olhinho.js` (liga sozinho, inclusive campo criado depois
   por JavaScript). Valor já salvo nunca volta do servidor, então
   o olhinho nunca mostra chave guardada — só o que a pessoa
   acabou de digitar.
2. **Acesso direto durante o desenvolvimento**: inicialmente sempre
   um botão "Acesso direto (desenvolvimento)" na entrada/Admin,
   sem senha. Emite passe assinado de 12h (`api/acesso.cjs`,
   `POST /api/acesso-direto`, cabeçalho `X-Acesso-Desenvolvimento`
   ou cookie) que trabalha como Admin nos dados/objetos/telas.
3. **Interruptor "Desenvolvimento acabou / produção"** na parte
   Admin: o Renato liga quando for vender/produção. Aí o acesso
   direto some na hora (passe antigo para de valer) e senha/token
   é exigida. Estado persistido na `configurar` do projeto
   (`MODO_PRODUCAO`, padrão desligado = desenvolvimento; não é
   segredo, fora do catálogo A–F, nenhum valor exposto).
   `GET /api/modo` é público (só o modo); `POST /api/modo` só com
   Admin de verdade — token Admin (letra A) ou login de
   administrador com senha. Sessão de desenvolvimento **não** liga
   nem desliga o interruptor; voltar a desenvolvimento também só
   pelo Admin.
4. **Segredo não enfraquece**: mesmo em desenvolvimento, salvar
   chave A–F, "Aplicar nas plataformas", redefinir senha,
   gerenciar usuários e o interruptor exigem token/senha real.
   Escrita Admin comum segue o estado: em desenvolvimento o passe
   escreve; em produção só token/login.

Primeiros projetos no padrão: Dinka01 1.2.0, Dinka02 0.7.0 e
Logzz02 0.3.0 (27/12/2026). Testes: `test/teste-acesso.cjs`.

## Backup padrão (27/12/2026, padrão Motos03)

Todo projeto nasce com backup completo do banco + código, tela Admin →
Backup, pelo módulo reutilizável `api/backup.cjs` (`criarBackup`),
copiado idêntico para o `api/` do projeto como os demais módulos:

- **Exportar**: todas as tabelas de dados do Neon do projeto, menos
  `configurar`/`configuracoes`/`segredos` (chaves A–F nunca vão no
  arquivo; recadastrar em Admin → Configurações) e menos credenciais
  (tabela `sessoes` fora; colunas senha/hash/token/secret fora,
  inclusive dentro de JSONB). Arquivo JSON com `contagens`,
  `total_tabelas`, `total_registros` e `tabelas`.
- **Restaurar**: upsert pela chave primária (id), pais FK antes dos
  filhos, **nunca apaga**; lote que falha tenta linha a linha e relata;
  sequência de identidade reajustada; usuário restaurado entra sem
  senha (marcador inválido) e redefine a senha; credencial de quem já
  existe não é tocada. Aceita também o formato `tables` do Motos03 e
  backup antigo com tabelas na raiz.
- **Diagnose**: só contagens por tabela, sem dado pessoal.
- **Aviso de 7 dias**: último export registrado (`backup_last_export`
  em `preferencias`/`settings`, ou auditoria); tela avisa vencido a
  partir de 7 dias ou quando nunca foi feito.
- **Código**: botão "Baixar código (.zip)" aponta para o zip do repo
  GitHub do projeto (`codigo: {repo, branch}` no `criarBackup`).
- **Rotas Admin**: `GET <base>/export`, `POST <base>/import`,
  `GET <base>/diagnose`, `GET <base>/estado` (base típica
  `/api/<projeto>/backup`). Acesso direto de desenvolvimento vale;
  produção ligada exige token/login de verdade.
- **Pacote guardado**: backup completo vai para a máquina do Renato,
  pasta da letra F (`PASTA_BACKUP`), em
  `_Bak/backup-completo-AAAA-MM-DD/` com BD JSON, zip do código,
  `COMO-RESTAURAR.md` e `MANIFESTO.md` com SHA-256; cópia com dados
  pessoais não fica na VM depois de conferir no PC.
- Testes: `test/teste-backup.cjs`. Primeiro projeto além do Motos03:
  Dinka02 0.9.0 (27/12/2026).
