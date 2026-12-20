// Relacao: liga tabela escrava a mestre, como SET RELATION TO no
// dBASE/Clipper e o Relation do DataEnvironment no Visual FoxPro.
// Quando o registro atual da mestre muda, a escrava filtra pela chave.
import type { Tabela } from './Tabela'

export class Relacao<M extends { id: number | string }, E extends { id: number | string }> {
  constructor(
    readonly mestre: Tabela<M>,
    readonly escrava: Tabela<E>,
    private chaveMestre: (m: M) => unknown,
    private chaveEscrava: (e: E) => unknown,
  ) {
    this.mestre.assinar(() => this.aplicar())
    this.aplicar()
  }

  aplicar() {
    const m = this.mestre.atual
    if (!m) { this.escrava.filtrar(() => false); return }
    const chave = this.chaveMestre(m)
    this.escrava.filtrar((e) => this.chaveEscrava(e) === chave)
  }
}
