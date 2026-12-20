// Controles basicos, nos moldes dos objetos visuais do VFP/VB:
// Botao (CommandButton), CaixaTexto (TextBox), CaixaEscrita (EditBox),
// CaixaSelecao (ComboBox) e Rotulo (Label).
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

export function Rotulo({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">{children}</label>
}

export function Botao(props: ButtonHTMLAttributes<HTMLButtonElement> & { primario?: boolean }) {
  const { primario, className = '', ...resto } = props
  return (
    <button
      {...resto}
      className={`rounded-lg px-4 py-2 text-sm font-medium shadow-sm disabled:opacity-50 ${
        primario ? 'bg-slate-900 text-white hover:bg-slate-700' : 'bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50'
      } ${className}`}
    />
  )
}

export function CaixaTexto(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none ${props.className ?? ''}`} />
}

// Caixa de escrita: texto longo, como o EditBox do VFP / TextBox multilinha do VB.
export function CaixaEscrita(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={4} {...props} className={`w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none ${props.className ?? ''}`} />
}

export function CaixaSelecao(props: SelectHTMLAttributes<HTMLSelectElement> & { opcoes: { valor: string; texto: string }[] }) {
  const { opcoes, ...resto } = props
  return (
    <select {...resto} className={`w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none ${props.className ?? ''}`}>
      {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
    </select>
  )
}

// Campo ligado a um campo do registro atual: o ControlSource do VFP
// (e o @ SAY/GET do Clipper). Le do registro e devolve a edicao ao salvar.
export function CampoLigado<T extends { id: number | string }>(props: {
  rotulo: string
  registro: T | null
  campo: keyof T & string
  aoMudar: (campo: string, valor: string) => void
  tipo?: string
  escrita?: boolean
}) {
  const valor = props.registro ? String(props.registro[props.campo] ?? '') : ''
  return (
    <div>
      <Rotulo>{props.rotulo}</Rotulo>
      {props.escrita
        ? <CaixaEscrita value={valor} onChange={(e) => props.aoMudar(props.campo, e.target.value)} />
        : <CaixaTexto type={props.tipo ?? 'text'} value={valor} onChange={(e) => props.aoMudar(props.campo, e.target.value)} />}
    </div>
  )
}
