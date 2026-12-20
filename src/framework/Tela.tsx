// TelaSimples: formulario ligado a Tabela (Form + ControlSource do VFP),
// com barra de navegacao primeiro/anterior/proximo/ultimo, novo, salvar
// e excluir. Abas: o PageFrame do VFP / TabStrip do VB.
import { useEffect, useState, type ReactNode } from 'react'
import type { Tabela } from './Tabela'
import { useTabela } from './Grid'
import { Botao, CampoLigado } from './controles'

export interface CampoTela<T> {
  campo: keyof T & string
  rotulo: string
  tipo?: string
  escrita?: boolean
}

export function TelaSimples<T extends { id: number | string }>(props: {
  tabela: Tabela<T>
  campos: CampoTela<T>[]
  titulo?: string
}) {
  const t = useTabela(props.tabela)
  const [rascunho, setRascunho] = useState<Record<string, string>>({})
  const [novo, setNovo] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => { setRascunho({}); setNovo(false) }, [t.atual?.id])

  const registro = novo
    ? ({ id: 0, ...Object.fromEntries(props.campos.map((c) => [c.campo, rascunho[c.campo] ?? ''])) } as unknown as T)
    : t.atual
      ? ({ ...t.atual, ...rascunho } as T)
      : null

  async function salvar() {
    try {
      const dados = Object.fromEntries(
        props.campos.map((c) => [c.campo, c.tipo === 'number' ? Number(rascunho[c.campo] ?? registro?.[c.campo] ?? 0) : (rascunho[c.campo] ?? registro?.[c.campo] ?? '')]),
      )
      if (novo) await t.inserir(dados as Omit<T, 'id'>)
      else await t.alterar(dados as Partial<T>)
      setMsg('Salvo.'); setNovo(false); setRascunho({})
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <section className="rounded-xl bg-white p-4 shadow">
      {props.titulo && <h3 className="mb-3 font-semibold">{props.titulo}</h3>}
      <div className="mb-4 flex flex-wrap gap-2">
        <Botao onClick={() => t.primeiro()} disabled={t.bof}>|◀ Primeiro</Botao>
        <Botao onClick={() => t.anterior()} disabled={t.bof}>◀ Anterior</Botao>
        <Botao onClick={() => t.proximo()} disabled={t.eof}>Próximo ▶</Botao>
        <Botao onClick={() => t.ultimo()} disabled={t.eof}>Último ▶|</Botao>
        <Botao onClick={() => { setNovo(true); setRascunho({}) }}>Novo</Botao>
        <Botao primario onClick={salvar} disabled={!registro}>Salvar</Botao>
        <Botao onClick={async () => { try { await t.excluir(); setMsg('Excluído.') } catch (e) { setMsg(e instanceof Error ? e.message : String(e)) } }} disabled={!t.atual || novo}>Excluir</Botao>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {props.campos.map((c) => (
          <CampoLigado
            key={c.campo} rotulo={c.rotulo} registro={registro} campo={c.campo}
            tipo={c.tipo} escrita={c.escrita}
            aoMudar={(campo, valor) => setRascunho((r) => ({ ...r, [campo]: valor }))}
          />
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Registro {t.total ? t.recno : 0} de {t.total}{novo ? ' · novo registro' : ''}{msg ? ` · ${msg}` : ''}
      </p>
    </section>
  )
}

export function Abas(props: { paginas: { titulo: string; conteudo: ReactNode }[] }) {
  const [ativa, setAtiva] = useState(0)
  return (
    <div className="rounded-xl bg-white shadow">
      <div className="flex gap-1 border-b px-2 pt-2">
        {props.paginas.map((p, i) => (
          <button
            key={p.titulo} onClick={() => setAtiva(i)}
            className={`rounded-t-lg px-4 py-2 text-sm font-medium ${i === ativa ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:text-slate-800'}`}
          >{p.titulo}</button>
        ))}
      </div>
      <div className="p-4">{props.paginas[ativa]?.conteudo}</div>
    </div>
  )
}
