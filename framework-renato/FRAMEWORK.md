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
(campos e métodos previstos, stubs). Tabelas novas detalhamos depois,
mudando aos poucos sem quebrar o código atual. Próximo detalhamento:
ligar cada projeto Neon ao seu Deploy/Espacos/Conexao/Segredos e
decidir as tabelas (provável uma por objeto, ligadas a projetos.id).
