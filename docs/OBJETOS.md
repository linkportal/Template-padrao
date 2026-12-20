# Objetos do framework — de onde veio cada um

O padrão do Renato é **orientação a objetos com telas centradas em
tabelas**, como nos sistemas xBase: Visual FoxPro, dBASE e Clipper.
O Visual Basic também tem muitos objetos, mas por dentro é diferente:
os objetos dele são principalmente visuais (Form, controles) e os dados
vêm de fora, via ADO/Recordset ligado a um banco externo — não existe o
cursor da tabela como objeto central da linguagem, como no xBase.
Aqui reproduzimos o modelo xBase em React + TypeScript.

## Mapeamento objeto a objeto

| Objeto nosso | Visual FoxPro | dBASE / Clipper | Visual Basic | O que faz |
|---|---|---|---|---|
| `Projeto` | Projeto (.PJX) + DataEnvironment | Programa principal + áreas de trabalho abertas | Projeto (.VBP) | Configuração do app e conjunto de tabelas abertas |
| `Conexao` | Connection / CursorAdapter | (não havia: arquivo .DBF direto) | Connection do ADO | Cliente da API Node/Vercel que fala com a Neon; guarda o token do Admin |
| `Tabela<T>` | Cursor (USE, GO TOP, SKIP, SEEK, SET FILTER) | Work area (SELECT, USE, SKIP, SEEK, SET FILTER) | Recordset do ADO (externo aos controles) | Registros + registro atual + navegação + inserir/alterar/excluir via API |
| `Relacao` | Relation no DataEnvironment | SET RELATION TO | (manual, via consulta) | Escrava filtra pela chave do registro atual da mestre |
| `GridSimples` | Grid | BROWSE | DataGrid / MSFlexGrid | Linhas da tabela; linha destacada = registro atual |
| `GridMestreEscravo` | Dois Grids + Relation | BROWSE + SET RELATION | Dois DataGrids ligados na mão | Mestre em cima, escravo filtrado embaixo |
| `TelaSimples` | Form com ControlSource | @ SAY / GET com READ | Form com controles ligados (DataSource) | Formulário ligado ao registro atual, com navegação e salvar |
| `CampoLigado` | TextBox com ControlSource | @ SAY/GET de um campo | TextBox ligado ao Recordset | Um campo do registro na tela |
| `Abas` | PageFrame / Page | (telas separadas) | TabStrip / SSTab | Páginas em abas |
| `ImpressaoDocumento` | Report (.FRX) | REPORT FORM / @ SAY para impressora | Printer / DataReport | Documento com CSS de impressão |
| `Botao` | CommandButton | (menu / @ PROMPT) | CommandButton | Botão padrão |
| `CaixaTexto` | TextBox | GET de uma linha | TextBox | Entrada de texto curto |
| `CaixaEscrita` | EditBox | Memo / GET multilinha | TextBox multilinha | Texto longo |
| `CaixaSelecao` | ComboBox | (lista via ACHOICE) | ComboBox | Lista de opções |
| `Rotulo` | Label | @ SAY | Label | Texto fixo ao lado do campo |

## Regras que acompanham os objetos

- **Leitura pública, escrita só do Admin autenticado.** A vitrine lê
  sem login; `Tabela.inserir/alterar/excluir` exige o token do Admin
  (`ADMIN_TOKEN` na Vercel/.env), enviado pela `Conexao` no cabeçalho
  `Authorization: Bearer ...`. Sem token, a API responde 401.
- A senha do banco (`DATABASE_URL`) nunca chega ao navegador: quem
  consulta a Neon é a API Node na Vercel.
- Uma tela nova nasce de uma `Tabela`: abrir a tabela no `Projeto`,
  mostrar no `GridSimples`/`TelaSimples`, relacionar com `Relacao`.

## Fontes consultadas

- Visual FoxPro — referência de objetos e do DataEnvironment:
  https://www.vfphelp.com/help/_5wn12pbfn.htm
- Hacker's Guide to Visual FoxPro — cursores, relações e grids:
  https://hackfox.github.io/section4/s4g591.html
- dBASE III — work areas, comandos de navegação e BROWSE:
  https://www.codearchaeology.dev/languages/dbase-iii/
