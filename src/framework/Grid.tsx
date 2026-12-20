// GridSimples e GridMestreEscravo: o Grid do VFP / BROWSE do Clipper.
// A linha destacada e o registro atual da Tabela; clicar navega o cursor.
import { useEffect, useReducer } from 'react'
import type { Tabela } from './Tabela'
import type { Relacao } from './Relacao'

export interface Coluna<T> {
  campo: keyof T & string
  titulo: string
  formatar?: (valor: any, registro: T) => string
}

export function useTabela<T extends { id: number | string }>(tabela: Tabela<T>) {
  const [, forcar] = useReducer((x: number) => x + 1, 0)
  useEffect(() => tabela.assinar(forcar), [tabela])
  return tabela
}

export function GridSimples<T extends { id: number | string }>(props: {
  tabela: Tabela<T>
  colunas: Coluna<T>[]
  titulo?: string
}) {
  const t = useTabela(props.tabela)
  return (
    <div className="overflow-hidden rounded-xl bg-white shadow">
      {props.titulo && <h3 className="border-b px-4 py-2 font-semibold">{props.titulo}</h3>}
      {t.erro && <p className="px-4 py-3 text-sm text-red-600">{t.erro}</p>}
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-100 text-slate-600">
          <tr>{props.colunas.map((c) => <th key={c.campo} className="px-4 py-2 font-medium">{c.titulo}</th>)}</tr>
        </thead>
        <tbody>
          {t.visiveis.map((r, i) => (
            <tr
              key={r.id}
              onClick={() => t.irPara(i)}
              className={`cursor-pointer border-t ${i === t.indiceAtual ? 'bg-slate-900 text-white' : 'hover:bg-slate-50'}`}
            >
              {props.colunas.map((c) => (
                <td key={c.campo} className="px-4 py-2">
                  {c.formatar ? c.formatar(r[c.campo], r) : String(r[c.campo] ?? '')}
                </td>
              ))}
            </tr>
          ))}
          {!t.visiveis.length && (
            <tr><td className="px-4 py-3 text-slate-500" colSpan={props.colunas.length}>
              {t.carregando ? 'Carregando…' : 'Nenhum registro'}
            </td></tr>
          )}
        </tbody>
      </table>
      <p className="border-t px-4 py-2 text-xs text-slate-500">
        Registro {t.total ? t.recno : 0} de {t.total}
      </p>
    </div>
  )
}

// Mestre em cima, escravo embaixo filtrado pela Relacao (SET RELATION).
export function GridMestreEscravo<M extends { id: number | string }, E extends { id: number | string }>(props: {
  relacao: Relacao<M, E>
  colunasMestre: Coluna<M>[]
  colunasEscrava: Coluna<E>[]
  tituloMestre?: string
  tituloEscrava?: string
}) {
  return (
    <div className="space-y-4">
      <GridSimples tabela={props.relacao.mestre} colunas={props.colunasMestre} titulo={props.tituloMestre} />
      <GridSimples tabela={props.relacao.escrava} colunas={props.colunasEscrava} titulo={props.tituloEscrava} />
    </div>
  )
}
