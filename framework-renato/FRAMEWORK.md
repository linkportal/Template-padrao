# Framework — inventário e migração

Criado em 23/12/2026 a pedido do Renato: "colocar as funções e os
programas que são em comum para todos os projetos, em um lugar
único semelhante a um framework". Consolida o que já se repetia em
Kaiross01, VFP05 e Motos03, sem quebrar nenhum deles — os projetos
continuam como estão; a migração de cada um para cá é passo seguinte,
um por vez, com teste.

## O que veio de cada projeto

| Peça | Origem | Como ficou aqui |
|---|---|---|
| Núcleo de API (`api/nucleo.cjs`) | Motos03 `api/core.cjs` (23/12), que já seguia o padrão Kaiross01/VFP05 | Parametrizado: `criarApi({servico, versao, tabelas, publicas, bloqueadas})`. Health, versão, dados genéricos, leitura pública/escrita Admin, chaves bloqueadas, campos dinâmicos em `dados` JSONB |
| Cliente Neon (`api/neon.cjs`) | Kaiross01/VFP05/Motos03 (endpoint SQL HTTP, sem dependência) | Função única `sqlNeon(env, query, params)`; também embutido no núcleo para o Worker não precisar de `require` |
| API genérica (`api/generica.cjs`, 27/12/2026) | Logzz02 (primeiro migrado) + padrão de objetos VFP05 | `criarApiGenerica({servico, versao, tabelas, publicas, objetos})`: health/versão/dados/configurar A–F (estado sem token, salvar com token) e objetos com métodos próprios em `/api/objeto/:nome/:metodo` (registro em `/api/objetos`). Site+API no mesmo Worker `nomeNN`, sem `-api`. Ver docs/PADRAO.md |
| Servidor local + gerador de Worker (`api/servidor.cjs`) | Kaiross01 `montarWorker()`, VFP05, Motos03 `api/server.cjs` | `criarServidor(config, porta)` e `montarWorker(config)` genéricos |
| Manifesto hash / Atualizar a versão (`api/manifesto.cjs`) | Kaiross01 13.04 + `docs/PADRAO-CODIGO.md` | `montarManifesto` + `compararManifestos` (baixar/publicar/conflito com registro da última sincronização). A tela do botão continua no Kaiross01; aqui fica a lógica comum |
| Transporte de dados (`web/transporte-neon.ts` + `IDataTransport.ts`) | Motos03 (interface que já existia para Supabase) | Generalizado: `VITE_API_URL`, token Admin só no sessionStorage |
| Preço (`web/preco.ts`) | Motos03 `src/utils/price.ts` (correção 23/12) | Igual, com desconto só quando original > venda |
| Mensagens (`web/mensagens.ts`) | Padrão Kaiross01/VFP05 (erro fixo copiável, sucesso 6s) | Implementação DOM sem dependência, reutilizável em qualquer tela |
| Tela de chaves (`web/chaves.ts`) | Kaiross01 13.04 e VFP05 Admin (letras A–F, uma por vez, "Onde pegar") | Definições padrão das 5 chaves comuns com rótulo simples e onde pegar; estado só configurada/não |

## Padrões registrados (docs)

- Um banco Postgres Neon por projeto, mesmo banco local e nuvem;
  Cloudflare não hospeda Postgres; SQLite/D1 descartados.
- Segredos: `DATABASE_URL` + `ADMIN_TOKEN` como Secret do Worker;
  demais chaves criptografadas na tabela de configurações do banco.
  (Decisão aberta no Kaiross01 sobre a exceção mínima de bootstrap
  continua aberta — o framework segue o caminho do Motos03.)
- Admin sem trava que não protege nada real; VFP05 sem senha por
  ordem do Renato — projeto pode declarar `publicas` amplas, mas a
  escrita continua exigindo token salvo decisão expressa dele.

## O que falta migrar (um projeto por vez, com teste)

1. **Motos03**: trocar `api/core.cjs`/`api/server.cjs` pela pasta
   `api/` daqui com a config das 43 tabelas; front usar
   `web/preco.ts`/`transporte-neon.ts` daqui. Só depois que os
   secrets do Worker `motos03-api` estiverem cadastrados e os dados
   importados — não mexer no meio da migração do banco.
2. **VFP05**: objetos pré-programados (Tabela, Grid, TelaSimples…)
   são a biblioteca de telas do padrão; extrair para `web/objetos/`
   quando ele voltar a ser mexido. Núcleo de API dele pode adotar
   `api/nucleo.cjs` mantendo a regra sem senha.
3. **Kaiross01**: adotar núcleo/servidor daqui na próxima versão
   publicada, junto da decisão do bootstrap; tela 13.04 passa a usar
   `web/chaves.ts` + `api/manifesto.cjs`.
4. **Template-padrão** (`_Template-padrão` na máquina do Renato e
   repo `linkportal/Template-padrao`): apontar para este framework
   como fonte das peças comuns, em vez de cópias soltas.
5. Backup de código/BD e tela completa do botão "Atualizar a
   versão" ainda só existem dentro do Kaiross01; extrair quando o
   segundo projeto precisar.

## Testes

`node test/teste.cjs` — versão, health sem segredos, tabela de
chaves 403, tabela fora da lista 404, leitura privada sem token
401, escrita desligada sem `ADMIN_TOKEN` 503, Worker gerado com
sintaxe válida, manifesto baixar/iguais/conflito. TypeScript de
`web/` conferido com `tsc --strict` (exceto `transporte-neon.ts`,
que usa `import.meta.env` do Vite e é conferido no build de cada
projeto).

## Admin de Configurações (23/12/2026)

Pedido do Renato: cartão do que falta + padrão de projeto novo com
site simples, Admin e Configurações onde ele coloca as chaves e o
sistema guarda na `Configurar` de cada projeto Neon e cadastra nas
plataformas sozinho. Implementado: `api/configurar.cjs` (catálogo
A–F, GET só estados, POST uma chave por vez, criptografia
AES-256-GCM, aplicar secrets no Cloudflare), tela
`web/admin-configuracoes.html`, modelo `template-projeto/` testado
local (site + /admin + /api/versao). Testes:
`node test/teste-configurar.cjs` (loja em memória + Cloudflare
mock; nenhum banco/Worker real tocado). Pendente para concluir a
virada Motos03/VFP05: token Cloudflare válido (os das Configurar
estavam inválidos) — com ele salvo na tela, o botão Aplicar grava
os secrets dos dois Workers sem clique manual no Cloudflare.

## Objetos Deploy, Conexao, Espacos, Segredos (23/12/2026)

Pedido do Renato: os 20 projetos Neon entraram na tabela `projetos`
do VFP05 (26 registros: 6 antigos intactos + 20 "Neon: ...", nos dois
bancos — o do site e a cópia no projeto vfp; sequência de id da cópia
estava atrasada e foi acertada). Objetos novos cadastrados na tabela
`objetos` (17 no total): Deploy (site no ar), Espacos (espaço de
código) e Segredos (chaves criptografadas) novos, Conexao enriquecida
com projetoNeon/bancoDados/branch. Métodos e funções de cada objeto
em arquivo separado com o mesmo nome: `objetos/Deploy.cjs`,
`objetos/Conexao.cjs`, `objetos/Espacos.cjs`, `objetos/Segredos.cjs`
(campos e métodos previstos, stubs).

## Objetos completos (23/12/2026, VFP05 1.1.0)

Renato cancelou o "aos poucos": desenvolvimento todo de uma vez.
Uma tabela por objeto, ligada a `projetos.id` (FK cascade):
`deploy`, `espacos`, `conexao`, `segredos` — criadas e populadas
nos dois bancos vfp05 (site e cópia) do inventário: deploy 23,
espacos 21, conexao 22, segredos 30 (só estrutura, nenhum valor;
leitura nunca devolve valor, só configurada/não; tabela bloqueada
na API genérica). Métodos reais nos `objetos/*.cjs` sobre base
comum `objetos/_crud.cjs` (CRUD validado; Deploy conferir health e
publicar delegado; Espacos conferir repo/pasta; Conexao testar e
listar tabelas; Segredos criptografar AES-256-GCM, listar estados,
aplicar nas plataformas por função injetada). Testes:
`node test/teste-objetos.cjs`. No VFP05: paleta com 17 objetos,
inspetor com lista de projeto, executar mostrando as linhas reais,
rotas `/api/deploy|espacos|conexao|segredos` local e nuvem.

## Publicado no GitHub (23/12/2026)

- **Onde**: https://github.com/linkportal/Template-padrao/tree/main/framework-renato
- **Commit**: `bbbf26ba6664b16ab0e88ff008d4b152564d88d9` (branch `main`,
  sobre `95a0312`), 26 arquivos, só adição — nada do template foi
  sobrescrito.
- **Decisão**: dentro do Template-padrao, em subpasta
  `framework-renato/`. Repo próprio separaria o versionamento, mas
  o App do GitHub não cria repositório (403 na tentativa) e um repo
  novo exigiria criação/seleção manual do Renato; o Template-padrao
  já é o lugar comum dele, já está acessível, e projeto novo gerado
  do template já nasce com o framework junto. A subpasta evita
  colisão com `api/`, `docs/` e `framework/` que o template já tem.
  Se um dia ele criar um repo próprio, a pasta se move inteira.
- **Fora da publicação**: `INVENTARIO-PROJETOS.md` ficou só local
  (tem IDs internos dos projetos Neon/Cloudflare). Nenhum `.env`,
  segredo ou dado pessoal foi publicado; varredura feita antes.
- **Testes antes do push**: `npm test` (teste.cjs +
  teste-configurar.cjs) verde na pasta local e na cópia publicada.
- Objetos `objetos/*.cjs` publicados como estavam no disco às
  22:59 UTC de 23/12/2026 (frente VFP05 trabalhando em paralelo).

## Integrações Logzz02 e InvistaTop01 (23/12/2026)

Encaixe no padrão sem quebrar o que está no ar, espelhado em
`integracoes/logzz02/` e `integracoes/invistatop01/` (fonte do que
foi publicado; registro de sync ao lado de cada pasta):

- Tabela `configurar` criada nos projetos Neon Logzz
  (`sparkling-moon-91414118`, 12→13 tabelas públicas) e invista-top
  (`nameless-smoke-76332046`, 6→7), 6 itens A–F só nomes, sem valores.
- Pacote aditivo por repo: `admin-configuracoes.html` na raiz (tela
  do framework aceitando `?api=` p/ apontar ao Worker, guardando o
  endereço) + `framework-renato/` com cópias de `api/configurar.cjs`
  e `api/neon.cjs`, `api/worker.js` gerado (neon+configurar
  embutidos, shim de Buffer/base64 p/ rodar sem nodejs_compat —
  roundtrip e AES-256-GCM testados sem Buffer global), `wrangler.toml`
  e `README-PADRAO.md`. Logzz02 ganhou `api/servidor-local.cjs`
  (porta 3402, testado); InvistaTop01 ganhou
  `backend/routes/configurar.js` montada no Express existente.
- Publicado no GitHub: `linkportal/logzz` commit `093d628f` (só
  arquivos novos) e `linkportal/InvistaTop01` commit `f60f3a4d`
  (arquivos novos + 1 linha no `backend/server.js`). Pages dos dois
  republica sozinho no push; sites atuais intocados.
- Cloudflare: nada publicado — tokens guardados inválidos. Workers
  novos `logzz02-api`/`invistatop01-api` prontos p/ `wrangler deploy`
  quando houver token válido; depois 3 secrets iniciais e A–F na
  tela (passo a passo no README-PADRAO de cada repo). O Worker
  estático `invistatop01` no ar não é substituído.

## Teste das configurar (24/12/2026, autorizado pelo Renato)

Valores só em memória; nenhum valor impresso/salvo. Resultado:

| Projeto (configurar) | A ADMIN_TOKEN | B DATABASE_URL | C NEON_API_KEY | D CLOUDFLARE_API_TOKEN | E ACCOUNT_ID | F pasta |
|---|---|---|---|---|---|---|
| motos (dark-hall, neondb) | presente | conecta, projeto motos/neondb, 44 tabelas | funciona (20 projetos) | **401 Invalid API Token** | presente (não conferível sem token válido) | PASTA_BACKUP presente |
| vfp (banco vfp05) | presente | conecta, mas aponta p/ banco vfp05 **antigo no projeto kaiross**, não p/ cópia no projeto vfp | funciona | **401 Invalid** | presente | nome é `Backups`, não `PASTA_BACKUP` |
| kaiross (banco kaiross) | `configuracoes` **vazia** (0 linhas) — sem configurar própria preenchida | — | — | — | — | — |
| kaiross (banco vfp05 antigo) | presente | idem vfp (antigo) | funciona | **401 Invalid** | presente | `Backups` |
| Logzz (neondb) | vazio | vazio | vazio | vazio | vazio | vazio |
| invista-top (neondb) | vazio | vazio | vazio | vazio | vazio | vazio |

- A/C/D/E são cópias idênticas em motos, vfp e vfp05-antigo (mesmo
  token Cloudflare inválido nos três). Nomes do motos já
  padronizados pelo Renato (`DATABASE_URL`, `NEON_API_KEY` sem
  espaço) — nada a renomear.
- **Nenhum token Cloudflare válido → nenhum secret aplicado, nenhum
  Worker publicado nesta rodada** (motos03-api 0.2.0 segue sem
  DATABASE_URL; vfp05 1.1.0 saudável no banco antigo; kaiross01
  0.7.0 bloqueado; logzz02-api/invistatop01-api inexistentes, 404).
- Kaiross01 opção A não executável a partir da configurar do
  kaiross: ela está vazia (sem DATABASE_URL/ADMIN_TOKEN/D/E).
- Correções do Renato: criar token Cloudflare novo (Workers
  Scripts: Edit) e salvar na letra D das configurar (motos, vfp e
  kaiross quando preencher); corrigir B do vfp p/ connection string
  do projeto vfp/banco vfp05; preencher configurar do kaiross
  (A–F) e as de Logzz/invista-top (todas vazias). Com D válido, o
  Aplicar grava os secrets e publica os Workers `-api`.

## Configurar em todos os 20 projetos (24/12/2026)

Tabela `configurar` criada onde faltava (16 projetos: kaiross,
wix, site, skywork, crm, izing, whaticket, dolibarr, odoo, wacrm,
deskcommcrm, realvest-clone, realvest, nexo-novo, nexo, motos
antigo), com as 6 linhas A–F vazias. Já existia em motos, vfp,
Logzz e invista-top. Verificado: 20/20 projetos com configurar e
6 itens; nenhum dado existente tocado; `configuracoes` do kaiross
mantida. Detalhe no INVENTARIO-PROJETOS.md.

## Automação de projeto novo completa (24/12/2026)

Projeto novo nasce completo, sem cartão de pendências (reforço do
Renato abaixo). Implementado em `ferramentas/criar-projeto.cjs` +
`ferramentas/neon-conector.py` (ponte com o conector Neon autorizado,
chave no cofre por surrogate):

```bash
node ferramentas/criar-projeto.cjs "Meu Projeto"
node ferramentas/criar-projeto.cjs "Meu Projeto" --dry-run  # só o plano
node ferramentas/criar-projeto.cjs "Meu Projeto" --aposentar
```

Um comando dado o nome, idempotente, tudo pelas conexões
autorizadas; nenhum valor de chave impresso, gravado em arquivo do
repo ou devolvido no resultado:

1. **Neon**: cria/localiza o projeto Neon próprio (um por projeto;
   lista com `limit=100` — a página padrão esconde projetos) e o
   banco dele (slug com `_`; projeto existente com configurar
   preenchida reaproveita esse banco). Connection string só em
   memória.
2. **Configurar A–F preenchida**: A) `ADMIN_TOKEN` gerado (nunca
   regenera token válido), B) `DATABASE_URL` do banco deste projeto,
   C/D/E copiados da configurar padrão (motos, depois vfp; a de mais
   chaves preenchidas) só se válidos — C conferida na API do Neon, D
   no verify do Cloudflare (inválida não é copiada e não trava nada:
   quem publica é o conector), E pelo formato — F) `PASTA_BACKUP`
   padrão. Segredos criptografados AES-256-GCM (`api/configurar.cjs`
   deriva a chave da `DATABASE_URL` quando não há `CHAVE_INTERNA`, e
   o base64 virou WebCrypto puro para rodar no Worker).
3. **Espaço de código**: pasta do `template-projeto/` com o
   framework embutido em `api/` (nucleo/configurar/neon/
   servidor-framework — repo autossuficiente) + repo GitHub criado
   (`create_repository`, privado por padrão) e empurrado pelo
   conector, quando o App permite.
4. **Worker inicial** publicado pelo conector Cloudflare
   (`montarWorker` completo: núcleo + Neon + Configurar + páginas
   embutidas), secrets `DATABASE_URL`/`ADMIN_TOKEN` aplicados no
   mesmo passo sem expor valor, rota workers.dev ligada, health e
   estados A–F do Admin conferidos ao vivo.
5. **VFP05**: projeto (uma informação por coluna, resumo A–F com os
   estados reais) + Deploy/Conexao/Espacos/Segredos ligados por
   `id_projeto`, Segredos só nome/estado — `objetos/Segredos.cjs`
   aceita registrar/atualizar só o estado `configurada`, sem o valor
   passar pelo VFP05.
6. **`--aposentar`**: marca estado/status aposentado no VFP05 e
   desliga a rota workers.dev, sem apagar banco, repo, Worker nem
   dados (reversível). Sem `CARTAO-PROJETO.md`: a saída é o resumo do
   que foi feito.

Testes: `node test/teste-criar-projeto.cjs` (Neon/GitHub/Cloudflare/
VFP05 falsos em memória + SQL com estado; dry-run sem rede, criação
completa com D inválido, segunda rodada sem duplicar nem regenerar
token, aposentadoria, projeto legado sem conexões). Teste ponta a
ponta com projeto real registrado na seção seguinte quando rodar.

## Projeto novo nasce completo, sem cartão (24/12/2026)

Reforço do Renato: nada de cartão de pendências. Projeto novo (e
projeto existente a completar) nasce completo: o Renato desenha, o
Muse configura direto pelas conexões autorizadas — Deploy,
Conexao, Espacos e Segredos na tabela `configurar` daquele projeto
— gerando/copiando o válido e publicando/aplicando segredos sem
expor valor (chat, cartão de aprovação e tela só veem estado
configurada/não). Só para se for tecnicamente impossível sem um
segredo que só ele tem, entregando o resto pronto e uma frase com o
clique dele. O `CARTAO-PROJETO.md` da automação deixa de ser o
produto: no máximo registro do que foi feito.

### Evidência do teste ponta a ponta (24/12/2026)

`node ferramentas/criar-projeto.cjs "Teste Automacao 01"` com projeto
real, depois `--aposentar`:

- Neon: projeto `teste-automacao-01` (`orange-king-06182268`) +
  banco `teste_automacao_01` criados pelo conector; os 20 projetos
  existentes intactos (21 no total com o de teste).
- Configurar A–F: A gerado, B banco novo, C copiada válida da
  configurar padrão (motos/neondb), D **não copiada** (guardada
  inválida; não travou nada, sem cartão), E copiada, F padrão —
  resumo `A sim · B sim · C sim · D não · E sim · F sim`, segredos
  criptografados, nenhum valor exibido.
- Pasta `~/workspace/projetos/teste-automacao-01` do template com
  framework embutido. Repo GitHub **não criado**: o App não tem
  permissão de criar repositórios (403 `Resource not accessible by
  integration`) — registrado no resumo, projeto nasceu completo sem
  repo; quando o repo existir e estiver selecionado no App, rodar o
  comando empurra tudo em um push único.
- Worker `teste-automacao-01-api` publicado em uma chamada única do
  conector (código + secrets + rota), health ao vivo
  `database=neon conectado, escrita=com token Admin`, Admin A–F
  conferido com o token gerado (só estados), sem token = 401.
- VFP05: projeto id 29 + Deploy/Conexao/Espacos (1 cada) + Segredos
  (6, só nome/onde pegar). A API ao vivo do VFP05 ainda recusa o
  campo de estado `configurada` em Segredos (framework já aceita em
  `objetos/Segredos.cjs`; falta publicar no VFP05) — resumo A–F no
  grid está correto.
- Idempotência provada em rodada repetida (tudo "já existia",
  token não regenerado). Aposentado: estado `concluido`, rota
  workers.dev desligada (404), banco/repo local/Worker/secrets e
  dados mantidos, nada apagado dos 20.
- Lote/mínimo de cartões: configurar em um upsert, Worker em uma
  publicação, GitHub em um push com todos os arquivos, framework no
  Template-padrao em um snapshot único.

## Replicar lote + preencher configurar (24/12/2026)

`ferramentas/replicar-e-preencher.cjs` (teste:
`node test/teste-replicar.cjs`, mocks em memória): replica o lote
dos projetos completados do banco do site para a cópia no projeto
Neon vfp e preenche as configurar vazias dos 20 projetos pelo mesmo
caminho do criar-projeto (gerar o gerável, copiar só o válido,
cifrar AES-256-GCM, escrita em lote, idempotente, sem apagar, sem
tocar Exemplos/testes do Renato). Na sessão privada de 24/12 de
manhã a SQL direta foi negada pela política da sessão
(`read_only_preparation`); a ferramenta ficou pronta para rodar na
conversa principal. Detalhe e lista do que continua vazio (letra D)
no INVENTARIO-PROJETOS.md.

### Executado em 24/12/2026 (rodada direta, sem cartão)

`node ferramentas/replicar-e-preencher.cjs` rodou de verdade:
cópia vfp acertada antes do lote (colunas novas de `projetos` +
índices + 20 nomes sem prefixo `Neon: `), replicação em lote
(projetos 21 atualizadas; deploy 23; espacos 19+2; conexao 21+1;
segredos 30 atualizadas + 96 inseridas), configurar dos 20
preenchidas (A gerado onde faltava, B do próprio banco e B do vfp
corrigido para o projeto vfp, C/E copiadas válidas da fonte motos,
D inválido não copiado, F padrão; tudo cifrado), estados A–F
sincronizados nas duas bases. Verificação por leitura: 21 projetos
replicáveis idênticos fonte×cópia; segredos.configurada=102 nas
duas bases. Continua vazio só o D) CLOUDFLARE_API_TOKEN em 18
projetos e presente mas inválido em motos/vfp — token novo do
Renato resolve. Nenhum valor exibido.

### VFP05 1.6.0 — próximos objetos do Motos (24/12/2026)

Trazidos como objetos completos (paleta, desenhar, inspetor,
executar com dados reais, métodos em arquivo próprio):
**GridEditavel** (DataTable: detalhe expansível, edição inline,
seleção múltipla/excluir em lote), **DetalheRegistro**
(DetailPanel), **Secao** (SectionShell), **ImportarCsv**
(ImportCsvModal, separador automático e modelo corrigido) e
**CartaoProduto** (ProductCard). Dogfooding no VFP05: detalhe do
projeto com DetalheRegistro, blocos do Editar projeto como Secao,
ImportarCsv na aba Banco. Melhoria do Grid pedida usando:
barrinha de rolagem horizontal fixa embaixo do grid e cabeçalho
fixo. Catálogo com 24 objetos. Detalhe em docs/OBJETOS-DO-MOTOS.md.

### VFP05 1.6.1 — Grid fiel ao original do Motos (24/12/2026)

Renato corrigiu: a barra fixa já existia no Motos e outras
diferenças não estavam refletidas. Causa: port parcial/
reimplementação em vez de cópia fiel. Método corrigido para todos
os objetos trazidos: comportamento fiel ao original, adaptando só
a ligação de dados. Grid refeito diferença a diferença contra o
Grid.tsx + useFitHeight (moldura de altura exata, densidades,
folha de edição, paginação completa, cartão automático com todas
as linhas, colunas width/align/hideInCard/sticky/sortable,
loading/vazio). Lista completa em docs/OBJETOS-DO-MOTOS.md.
