# Objetos do Motos — inventário para o VFP05 (2026-12-24)

Estudo de objetos que o Renato já fazia no Motos03
(`src/components/feature/`, 22 componentes). O que dá para trazer
como objeto do VFP05 (paleta, desenhar, inspetor, executar):

## Trazido agora (VFP05 1.5.0)

- **Grid** (`Grid.tsx`, 521 linhas) — "Objeto Grid — componente
  padrão de planilha do sistema", o mesmo do Admin → Banco de Dados
  do Motos: cabeçalho fixo, ordenar clicando no nome da coluna,
  busca, paginação 25/página, índice, linhas listradas/compactas,
  alternar Grade/Cartão, coluna de ações fixa. No VFP05 virou objeto
  completo (paleta, desenhar, inspetor com tabela/colunas/modo/
  linhas por página, executar com dados reais, linha clicada vira o
  registro atual). **A tela Projetos do VFP05 é renderizada pelo
  próprio objeto Grid** (dogfooding), para usar e sugerir melhorias.
  Métodos puros em `objetos/Grid.cjs` do framework.
- **Backup** virou o 5º objeto inicial do projeto (não é do Motos;
  pedido do Renato junto): `objetos/Backup.cjs`, tabela `backup`.

## Trazidos na 1.6.0 (2026-12-24)

- **GridEditavel** (`DataTable.tsx`) — planilha completa: variante
  detalhe expansível, busca, ordenação, paginação, Grade/Cartão e,
  além do original, edição inline da célula gravando na tabela e
  seleção múltipla com excluir em lote. Métodos em
  `objetos/GridEditavel.cjs`.
- **DetalheRegistro** (`DetailPanel.tsx`) — painel do registro
  selecionado (cabeçalho com selo/total + grade de cartões de
  campo), acompanha o registro atual. Dogfooding: detalhe do
  projeto abaixo do grid Projetos. `objetos/DetalheRegistro.cjs`.
- **Secao** (`SectionShell.tsx`) — moldura Indicadores/Grade ou
  empilhado. Dogfooding: blocos do Editar projeto são seções.
  `objetos/Secao.cjs`.
- **ImportarCsv** (`ImportCsvModal.tsx`) — arquivo/prévia/
  obrigatórias bloqueando/importar/resumo, separador automático
  (, ou ;) e modelo com todas as colunas (correções do original).
  Dogfooding: aba Banco do VFP05. `objetos/ImportarCsv.cjs`.
- **CartaoProduto** (`ProductCard.tsx`) — vitrine em cartões com
  foto, selo, desconto %, preço e preço antigo riscado.
  `objetos/CartaoProduto.cjs`.
- Melhoria do Grid pedida usando: barrinha de rolagem horizontal
  fixa embaixo do grid (área de linhas com altura própria e
  rolagem interna) e cabeçalho fixo no topo.

## Candidatos para depois (na ordem sugerida)

1. **DataTable** (`DataTable.tsx`, 473) — planilha mais completa que
   o Grid (edição, seleção, ações em lote). Trazer como evolução do
   Grid ou objeto GridEditavel.
2. **DetailPanel** (`DetailPanel.tsx`, 118) — painel de detalhe do
   registro selecionado; combina com Grid (mestre-detalhe visual).
3. **SectionShell** (`SectionShell.tsx`, 84) — moldura de seção com
   título/ações; vira objeto Secao/Agrupador.
4. **ImportCsvModal** (`ImportCsvModal.tsx`, 255) — importar CSV
   para uma tabela; objeto ImportarCsv.
5. **ProductCard** (cartão de produto da vitrine) — objeto
   CartaoProduto para telas de loja.
6. **PlatformBadge / PlatformFilter** (36/27) — selo e filtro de
   plataforma (Mercado Livre, Shopee...); objetos pequenos de
   marketplace.
7. **ChannelScopeBar** (`ChannelScopeBar.tsx`, 66) — seletor de
   canal/loja no topo; parecido com o seletor de conexão novo.
8. **ConnectionFormModal / TransferCell** (`connections/`, 301/133)
   — formulário de conexão de canal; referência para o objeto
   Conexão ganhar tela de cadastro completa.
9. **PurchaseOrderFormSection** (576) — seção de formulário de
   pedido de compra; grande e específico do Motos, fica por último.
10. **Navbar / Footer / AdminLayout / StoreHeroMedia** — molduras de
    site/loja; úteis quando o VFP05 desenhar vitrine.
11. **AdminGuard / AuthGuard** — trava de login; só se o Renato pedir
    senha de volta em algum projeto (no VFP05 ele mandou tirar).

Nada foi apagado do Motos; o Grid foi reaproveitado como estudo,
reescrito no padrão do VFP05 (sem React), mantendo o comportamento.

## Grid fiel ao original — diferenças encontradas e corrigidas (1.6.1, 24/12/2026)

O Renato apontou: a barra fixa já estava corrigida no Motos e outras
diferenças não estavam no VFP05. Causa, plainly: a primeira versão
foi **port parcial/reimplementação** a partir de estudo do componente,
não cópia fiel do `Grid.tsx` + `useFitHeight.ts`. Método corrigido:
**objeto trazido = comportamento fiel ao original, adaptando só a
ligação de dados** (sem React). Comparado com o clone Motos03
(`src/components/feature/Grid.tsx`, 521 linhas); GitHub é a mesma
base do clone.

Diferença a diferença (original → como estava → agora):

1. **Rolagem/moldura**: `useFitHeight` mede a altura exata que sobra
   da tela (mín. 240, rodapé fora da rolagem, mantém a medida se a
   página rolou) → estava `max-height:62vh` → agora medição igual,
   barras paradas na moldura, inclusive a horizontal.
2. **Cabeçalho**: fixo, uppercase 10px, tracking, fundo próprio →
   estava 13px normal → agora igual ao original.
3. **Densidade**: ultra/compact/normal (célula 3px, fonte 10/12/14,
   linha ~22px) → não existia → atributo + inspetor, padrão compact.
4. **Folha de edição**: clicar na linha abre painel à direita em
   altura total com fundo escuro → não existia no Grid → agora abre
   com os campos do registro e Salvar grava no Neon (atributo
   folhaEdicao, coluna do lápis).
5. **Paginação**: rodapé "1–25 de N registros", "filtrado de M",
   botões primeira/anterior/página-total/próxima/última com
   disabled → estava Anterior/Próxima e contagem na barra → agora
   igual; página volta a 0 ao buscar/ordenar.
6. **Cartão**: mostra TODAS as linhas filtradas, cartão automático
   com 1ª coluna como título e demais rótulo:valor à direita,
   `hideInCard` → estava paginado, rótulo acima do valor → agora
   igual ao original.
7. **Colunas**: width, align, className, hideInCard, sticky no
   cabeçalho e na célula, sortable por coluna (seta só nas
   ordenáveis), sortValue → sticky só na célula e tudo ordenável →
   agora tudo respeitado.
8. **Busca**: campo à direita com ícone, largura fixa, searchKeys
   opcional → busca simples → agora igual.
9. **Alternar Grade/Cartão**: pill com ícones e aria-pressed →
   botões simples → agora pill igual.
10. **Estados**: loading com spinner e vazio com ícone+mensagem+dica
    centrados → texto numa linha → agora igual.
11. **Estilos**: listrado/bordas/índice ligáveis, hover na linha,
    índice tabular centrado → fixos → agora atributos fiéis.

## Inventário fechado — todos os objetos do Motos (1.7.0, 24/12/2026)

Componentes compartilhados do Motos03: 22 em `src/components/`
(base 2 + feature 17 + connections 3) + ProductCard em
`src/pages/products/components/`. Todos trazidos:

- Já estavam: Grid, GridEditavel (DataTable), DetalheRegistro
  (DetailPanel), Secao (SectionShell), ImportarCsv, CartaoProduto.
- Trazidos na 1.7.0: DialogoConfirmacao (ConfirmDialog),
  DescricaoFormatada (RichDescription), ProtecaoAdmin (AdminGuard),
  ProtecaoLogin (AuthGuard), FaixaEscopoCanal (ChannelScopeBar),
  SeloDepartamento (PlatformBadge), FiltroDepartamento
  (PlatformFilter), ColunaReferencia (RefColumn), MidiaCapaLoja
  (StoreHeroMedia), PainelFalhasSincronizacao (SyncFailuresPanel),
  MolduraAdmin (AdminLayout), BarraNavegacao (Navbar), RodapeLoja
  (Footer), FormularioPedidoCompra (PurchaseOrderFormSection),
  HistoricoCodigo (CodeHistoryModal), FormularioConexaoCanal
  (ConnectionFormModal), CelulaTransferencia (TransferCell).

Catálogo VFP05: 41 objetos. Padrão do Renato garantido: **o objeto
faz a chamada da API** (`ObjetoApi.doObjeto(nome).listar/salvar` no
VFP05; `api.listar/salvar` no arquivo de métodos de cada objeto no
framework) — a tela só coloca o objeto. E o **grid de objetos**:
aba Objetos renderizada pelo próprio objeto Grid, clicar na linha
abre o editor de prompt/atributos abaixo.

## Plano do clone Motos OO (registrado, não começado)

Projeto novo separado no VFP05 (ex.: "Motos OO"), nascendo com tela
inicial e os 5 objetos; versão código puro (Motos03/e-motos.net.br)
intocada. Dados: Neon projeto motos (backup importado). Telas do
site atual (61 rotas) mapeadas para objetos:

- Vitrine: `/` BarraNavegacao+MidiaCapaLoja+CartaoProduto+RodapeLoja;
  `/produtos` FiltroDepartamento+CartaoProduto+DescricaoFormatada;
  `/produto/:id` DetalheRegistro+DescricaoFormatada;
  `/carrinho`,`/checkout`,`/meus-pedidos` Grid+DetalheRegistro;
  `/auth` ProtecaoLogin.
- Admin (ProtecaoAdmin+MolduraAdmin): dashboard Secao; pedidos/
  produtos/categorias/clientes/cupons GridEditavel+ColunaReferencia+
  SeloDepartamento+ImportarCsv; canais/conexões
  FormularioConexaoCanal+CelulaTransferencia+FaixaEscopoCanal+
  PainelFalhasSincronizacao+HistoricoCodigo; compras
  FormularioPedidoCompra; financeiro/crm/marketing Grid+Secao+
  DetalheRegistro; banco GridEditavel+ImportarCsv; backup/deploy/
  configuracoes objetos Backup/Deploy/Segredos/Conexao.

## Admin do clone Motos OO (VFP05 1.10.4, 2026-12-24)
Telas Admin só com objetos no projeto Motos OO: Admin (MolduraAdmin menu por grupos navegando entre telas + Secao indicadores), Admin Produtos/Categorias (GridEditavel gravando pela motos03-api manage-products: edição inline, novo, excluir em lote, variantes/SKUs preservados na edição), Admin Canais (FaixaEscopoCanal com contadores reais, Grid channel_sites, FormularioConexaoCanal, CelulaTransferencia enviar/receber), Admin Compras (Grid purchase_orders + FormularioPedidoCompra), Admin Pedidos e Contatos (Grid order_headers/contacts), Admin Configurações (Segredos modo A-F, uma chave por vez).
Objeto chama a API externa pelo servidor (`POST /api/objeto-externo`): token A) do projeto lido da configurar dele, valor nunca na tela; Worker a Worker por service binding (workers.dev direto dá erro 1042). Publicação do vfp05 precisa manter o binding `API_EXTERNA_MOTOS03` -> `motos03-api` no metadata, além de keep_bindings secret/plain.
