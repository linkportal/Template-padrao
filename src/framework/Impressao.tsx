// ImpressaoDocumento: o Report do VFP / relatorio do Clipper, via
// impressao do navegador com CSS @media print (so o documento sai).
import type { ReactNode } from 'react'
import { Botao } from './controles'

export function ImpressaoDocumento(props: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-white p-4 shadow">
      <div className="mb-3 flex items-center justify-between print:hidden">
        <h3 className="font-semibold">{props.titulo}</h3>
        <Botao primario onClick={() => window.print()}>Imprimir</Botao>
      </div>
      <div className="documento-impressao">{props.children}</div>
      <style>{`@media print {
        body * { visibility: hidden; }
        .documento-impressao, .documento-impressao * { visibility: visible; }
        .documento-impressao { position: absolute; inset: 0; padding: 24px; }
      }`}</style>
    </section>
  )
}
