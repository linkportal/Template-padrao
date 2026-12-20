import { useEffect, useMemo, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { CheckCircle2, Database, Rocket } from 'lucide-react'
import {
  Projeto, Tabela, Relacao, GridSimples, GridMestreEscravo,
  TelaSimples, Abas, ImpressaoDocumento, Botao, CaixaTexto, Rotulo,
} from './framework'

// Exemplo do padrao de objetos: Projeto abre as Tabelas (cursores),
// a Relacao liga pedidos ao produto mestre, Grid/Tela mostram o cursor.
interface Produto { id: number; name: string; price_cents: number; stock: number }
interface Pedido { id: number; product_id: number; total_cents: number; status: string }

const projeto = new Projeto({ nome: 'Novo projeto no padrão', porta: 3400 })
const produtos = projeto.abrirTabela(new Tabela<Produto>('products', projeto.conexao))
const pedidos = projeto.abrirTabela(new Tabela<Pedido>('orders', projeto.conexao))
const relacao = new Relacao(produtos, pedidos, (p) => p.id, (o) => o.product_id)

const reais = (centavos: number) => (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function Inicio() {
  const [saude, setSaude] = useState('verificando a API…')
  const [token, setToken] = useState('')
  useEffect(() => {
    projeto.conexao.saude()
      .then((d) => setSaude(d.ok ? `API ok · banco: ${d.database}` : 'API respondeu com erro'))
      .catch(() => setSaude('API local não respondeu (normal no Vite puro; ela roda na Vercel)'))
    produtos.abrir()
    pedidos.abrir()
  }, [])
  const colunasProduto = useMemo(() => [
    { campo: 'id' as const, titulo: 'Código' },
    { campo: 'name' as const, titulo: 'Produto' },
    { campo: 'price_cents' as const, titulo: 'Preço', formatar: (v: number) => reais(v) },
    { campo: 'stock' as const, titulo: 'Estoque' },
  ], [])
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-8">
      <h1 className="text-3xl font-bold">{projeto.nome}</h1>
      <p className="text-slate-600">React + TypeScript + Vite + Tailwind · API Node na Vercel · Neon · Asaas · objetos estilo FoxPro/dBASE/Clipper</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-4 shadow"><CheckCircle2 className="mb-2" />Frente pronta</div>
        <div className="rounded-xl bg-white p-4 shadow"><Database className="mb-2" />{saude}</div>
        <div className="rounded-xl bg-white p-4 shadow"><Rocket className="mb-2" /><Link className="underline" to="/checklist">Checklist de publicação</Link></div>
      </div>
      <div className="flex items-end gap-2 rounded-xl bg-white p-4 shadow">
        <div className="flex-1">
          <Rotulo>Token do Admin (para gravar; leitura é pública)</Rotulo>
          <CaixaTexto type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ADMIN_TOKEN" />
        </div>
        <Botao primario onClick={() => projeto.conexao.entrarAdmin(token)}>Entrar como Admin</Botao>
      </div>
      <Abas paginas={[
        { titulo: 'Produtos', conteudo: <GridSimples tabela={produtos} colunas={colunasProduto} titulo="Produtos (Tabela + Grid)" /> },
        {
          titulo: 'Cadastro',
          conteudo: (
            <TelaSimples
              tabela={produtos} titulo="Produto (Tela ligada ao registro atual)"
              campos={[
                { campo: 'name', rotulo: 'Nome' },
                { campo: 'price_cents', rotulo: 'Preço (centavos)', tipo: 'number' },
                { campo: 'stock', rotulo: 'Estoque', tipo: 'number' },
              ]}
            />
          ),
        },
        {
          titulo: 'Mestre-escravo',
          conteudo: (
            <GridMestreEscravo
              relacao={relacao} tituloMestre="Produtos" tituloEscrava="Pedidos do produto"
              colunasMestre={colunasProduto}
              colunasEscrava={[
                { campo: 'id', titulo: 'Pedido' },
                { campo: 'total_cents', titulo: 'Total', formatar: (v: number) => reais(v) },
                { campo: 'status', titulo: 'Situação' },
              ]}
            />
          ),
        },
        {
          titulo: 'Impressão',
          conteudo: (
            <ImpressaoDocumento titulo="Lista de produtos">
              <h2 className="mb-2 text-xl font-bold">Produtos</h2>
              {produtos.visiveis.map((p) => (
                <p key={p.id} className="flex justify-between border-b py-1 text-sm">
                  <span>{p.name}</span><span>{reais(p.price_cents)}</span>
                </p>
              ))}
            </ImpressaoDocumento>
          ),
        },
      ]} />
    </main>
  )
}

function Checklist() {
  const itens = [
    'Rodar local: npm install && npm run dev (porta 3400)',
    'Criar o banco na Neon e colar a DATABASE_URL só no .env / na Vercel',
    'Definir o ADMIN_TOKEN no .env / na Vercel (escrita só do Admin)',
    'Subir para um repositório novo no GitHub (sem segredo no código)',
    'Importar o repositório na Vercel e cadastrar as variáveis de ambiente',
    'Conferir /api/health no ar antes de divulgar o link',
    'Local como serviço: pm2-template/setup.bat + auto-start/setup.bat + watchdog/install-watchdog.bat',
    'Pagamento: Asaas em sandbox primeiro; produção só com aprovação',
  ]
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-bold">Checklist do novo projeto</h1>
      <ul className="mt-4 space-y-2">{itens.map((i) => <li key={i} className="rounded-lg bg-white p-3 shadow">{i}</li>)}</ul>
      <p className="mt-4"><Link className="underline" to="/">Voltar</Link></p>
    </main>
  )
}

export default function App() {
  return <Routes><Route path="/" element={<Inicio />} /><Route path="/checklist" element={<Checklist />} /></Routes>
}
