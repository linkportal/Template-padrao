# Framework do Renato — peças comuns de todos os projetos

Um lugar único com o que se repete em todo projeto: API, banco,
Admin de Configurações com as chaves, mensagens, preços, objetos
de estrutura e o botão "Atualizar a versão". Projeto novo não
começa do zero: ele usa estas peças e só escreve o que é dele
(telas, tabelas e regras do negócio).

## O padrão em uma frase

**Código local e na Cloudflare, um banco só no Neon, tudo grátis.**
O mesmo código roda na máquina e na nuvem; os dois consultam o
mesmo banco Postgres no Neon — o que grava num lado aparece no outro.

## Como um projeto novo usa — um comando só, nasce completo

**Projeto novo nasce completo, sem cartão de pendências** (padrão do
Renato, 24/12/2026): ele só desenha sistemas/projetos; a automação
faz tudo pelas conexões autorizadas (Neon, GitHub e Cloudflare pelo
conector do Muse), inclusive os 4 objetos **Deploy, Conexao,
Espacos e Segredos**:

```bash
node ferramentas/criar-projeto.cjs "Meu Projeto"
# conferir antes, sem criar nada:
node ferramentas/criar-projeto.cjs "Meu Projeto" --dry-run
```

O que é criado/preenchido automaticamente (idempotente: rodar de
novo não duplica nem regenera o que já existe):

1. **Projeto Neon próprio + banco** — cria/localiza pelo conector
   autorizado (ou `NEON_API_KEY` no ambiente), um projeto Neon por
   projeto, com o banco dele.
2. **Configurar A–F preenchida** — A) `ADMIN_TOKEN` gerado, B)
   `DATABASE_URL` do banco novo, C) `NEON_API_KEY`, D)
   `CLOUDFLARE_API_TOKEN` e E) `CLOUDFLARE_ACCOUNT_ID` copiados da
   configurar padrão só se válidos (D inválido não é copiado e não
   trava nada), F) `PASTA_BACKUP` padrão. Segredos criptografados
   (AES-256-GCM); nenhum valor exibido, impresso ou gravado em
   arquivo do repo.
3. **Espaço de código** — pasta local do `template-projeto/` com o
   framework embutido (repo autossuficiente) + repo GitHub criado e
   empurrado pelo conector, quando o App permite.
4. **Worker inicial no Cloudflare** pelo conector, com os secrets
   `DATABASE_URL` e `ADMIN_TOKEN` aplicados sem expor valor: site
   simples + Admin de Configurações + API já no ar, health conferido.
5. **VFP05** — projeto registrado (uma informação por coluna) + os 4
   objetos ligados por `id_projeto`; Segredos só nome e estado
   configurada/não, nenhum valor.

Sem `CARTAO-PROJETO.md`, sem lista de pendências para o Renato
resolver. Opções: `--dry-run`, `--aposentar` (marca aposentado e
desliga a rota, sem apagar nada), `--neon-projeto`, `--banco`,
`--repo`, `--publico`, `--pasta`, `--descricao`, `--space`,
`--backups`, `--fonte-configurar`, `--sem-github`, `--sem-worker`,
`--sem-copiar`, `--sem-vfp05`, `--sem-pasta` (`--ajuda` mostra tudo).

### Por baixo / caminho manual

O caminho pronto é a pasta [`template-projeto/`](template-projeto/):
site simples + Admin de Configurações, já funcionando. Sem a
automação, os passos são os mesmos, na mão:

1. **Copiar `template-projeto/`** e trocar o nome do projeto em
   `api/servidor.cjs` (`servico` e as tabelas do negócio).
2. **Banco**: criar **um projeto Neon só para este projeto** (um
   projeto Neon por projeto — nunca banco de um projeto dentro do
   projeto Neon de outro). A tabela `Configurar`, onde as chaves
   deste projeto ficam guardadas, é criada sozinha na primeira
   gravação.
3. **Rodar local**: `node api/servidor.cjs` e abrir
   `http://localhost:3400/admin`.
4. **Preencher as chaves** na tela do Admin (abaixo), uma por vez.
5. **Aplicar nas plataformas**: botão no fim da tela — grava
   `DATABASE_URL` e `ADMIN_TOKEN` como segredos do Worker no
   Cloudflare automaticamente. Sem clicar lá, sem colar chave em
   chat.
6. **Publicar**: gerar o Worker com `montarWorker` e publicar; o
   site e o Admin vão junto.

## Admin de Configurações — padrão A–F, uma chave por vez

Todo projeto nasce com o Admin de Configurações
(`api/configurar.cjs` + `web/admin-configuracoes.html`). Cada chave
tem letra de referência, caixa própria, Salvar próprio e um "Onde
pegar". A tela mostra só **configurada / não configurada** — o
valor nunca é exibido de volta. Salva, a chave fica guardada
criptografada (AES-256-GCM) na tabela `Configurar` do projeto Neon
daquele projeto.

| Letra | Chave | O que é |
|---|---|---|
| A | `ADMIN_TOKEN` | Token do Admin — a senha que libera gravar dados; você inventa |
| B | `DATABASE_URL` | Endereço do banco Neon deste projeto |
| C | `NEON_API_KEY` | Chave da conta Neon — criar/alterar bancos e tabelas |
| D | `CLOUDFLARE_API_TOKEN` | Chave da conta Cloudflare — publicar e gravar segredos |
| E | `CLOUDFLARE_ACCOUNT_ID` | Número da conta Cloudflare (não é senha) |
| F | `PASTA_BACKUP` | Pasta de backup na sua máquina |

Na primeira vez, sem token, a tela abre em modo inicial. Depois
que a chave A é salva, a tela passa a pedir o token para abrir.
Não existe botão "salvar tudo": salva-se uma chave de cada vez,
copiando e salvando cada uma.

**Aplicar nas plataformas**: com as chaves salvas, um botão grava
`DATABASE_URL` e `ADMIN_TOKEN` como segredos do Worker no
Cloudflare, usando a chave D — o sistema cadastra nas plataformas
sozinho, e nenhum valor de chave passa pelo chat.

## O que tem aqui

| Pasta | Peça | Para que serve |
|---|---|---|
| `api/nucleo.cjs` | Núcleo da API | `/api/health`, `/api/versao`, `/api/dados/:tabela` (ler/gravar). Leitura pública só do catálogo, escrita só com token do Admin, tabela de chaves bloqueada |
| `api/configurar.cjs` | Admin de Configurações | Catálogo A–F, guarda criptografado na `Configurar`, botão Aplicar nas plataformas |
| `api/neon.cjs` | Cliente Neon | Fala com o Postgres do Neon pela internet, sem instalar nada |
| `api/servidor.cjs` | Servidor + Worker | Roda a API na máquina e gera o código do Cloudflare Worker com o mesmo núcleo |
| `api/manifesto.cjs` | Atualizar a versão | Compara os arquivos dos dois lados por hash e diz o que baixar, publicar ou decidir (conflito) |
| `web/admin-configuracoes.html` | Tela do Admin | A tela de Configurações pronta, letras A–F |
| `web/chaves.ts` | Tela de chaves | Definições das chaves com rótulo simples e "Onde pegar" |
| `web/transporte-neon.ts` | Transporte de dados | A tela lê/grava pela API sem saber de banco |
| `web/preco.ts` | Preço | Preço em reais sempre com 2 casas; desconto só quando o original é maior |
| `web/mensagens.ts` | Mensagens | Erro fixo na tela com botão Copiar; sucesso some em 6 segundos |
| `template-projeto/` | Projeto novo pronto | Site simples + Admin, para copiar e começar |
| `ferramentas/criar-projeto.cjs` | Automação de projeto novo | Um comando, projeto nasce completo sem cartão: Neon+banco, configurar A–F preenchida, pasta+repo, Worker com secrets, VFP05 com 4 objetos (acima) |
| `objetos/` | Objetos de estrutura | `Deploy`, `Conexao`, `Espacos` e `Segredos` (abaixo) |
| `docs/PADRAO.md` | Padrão comum | Resumo das regras que valem para todos os projetos |

## Objetos Deploy, Conexao, Espacos e Segredos

Quatro objetos que descrevem a estrutura de qualquer projeto, um
arquivo por objeto em `objetos/`:

- **Deploy** — onde o site está no ar e como publica (plataforma,
  endereço, versão publicada, conferência de health/versão).
- **Conexao** — como o projeto liga no banco (projeto Neon, banco,
  branch), sem guardar valor de chave.
- **Espacos** — onde o código mora (pasta local, repositório,
  espaço de trabalho).
- **Segredos** — quais chaves o projeto tem e onde cada uma fica
  guardada (nome e lugar, nunca o valor).

## Regras que valem para todos

- Leitura pública, escrita só do Admin com token. Sem token
  cadastrado, a escrita fica desligada.
- Tabela de chaves (`Configurar`/`configuracoes`) nunca é exposta
  pela API genérica.
- Chave se cadastra uma por vez, na tela, com "Onde pegar".
  Nunca colar chave no chat, nunca chave no código nem no GitHub.
- Um projeto Neon por projeto, com sua própria `Configurar`; o
  mesmo banco para local e nuvem. Nada de banco local separado
  (SQLite/D1).
- Erro fica fixo e copiável; sucesso some em 6 segundos.
- Um botão só, "Atualizar a versão", ativo só quando há diferença;
  conflito nunca é sobrescrito em silêncio. Nada de zip manual.

## Testes

```bash
npm test
```

Roda `test/teste.cjs` (núcleo, Worker gerado, manifesto),
`test/teste-configurar.cjs` (Admin de Configurações com loja em
memória e Cloudflare simulado), `test/teste-objetos.cjs` (os 4
objetos com SQL falso) e `test/teste-criar-projeto.cjs` (automação
de projeto novo completo com Neon/GitHub/Cloudflare/VFP05 falsos em memória, dry-run e
idempotência — nenhum projeto real é tocado).

Detalhe do que veio de cada projeto e o que falta migrar:
[FRAMEWORK.md](FRAMEWORK.md).
