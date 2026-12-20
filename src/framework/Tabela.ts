// Tabela<T>: o cursor xBase (dBASE/Clipper/VFP) em TypeScript.
// Guarda os registros, o registro atual (recno) e navega como GO TOP,
// SKIP, SKIP -1, GO BOTTOM, SEEK e SET FILTER. Grava pela API com token
// do Admin. Componentes React escutam mudancas com assinar().
import type { Conexao } from './Conexao'

export type Ouvinte = () => void

export class Tabela<T extends { id: number | string }> {
  readonly nome: string
  registros: T[] = []
  indiceAtual = -1 // -1 = nenhum registro (EOF/BOF)
  filtro: ((r: T) => boolean) | null = null
  carregando = false
  erro: string | null = null
  private ouvintes = new Set<Ouvinte>()

  constructor(nome: string, private conexao: Conexao, private recurso?: string) {
    this.nome = nome
    this.recurso = recurso ?? nome
  }

  assinar(o: Ouvinte): () => void {
    this.ouvintes.add(o)
    return () => this.ouvintes.delete(o)
  }
  private avisar() { this.ouvintes.forEach((o) => o()) }

  // Registros visiveis, ja com o filtro aplicado (SET FILTER).
  get visiveis(): T[] {
    return this.filtro ? this.registros.filter(this.filtro) : this.registros
  }
  get atual(): T | null { return this.visiveis[this.indiceAtual] ?? null }
  get recno(): number { return this.indiceAtual + 1 }
  get total(): number { return this.visiveis.length }
  get bof(): boolean { return this.indiceAtual <= 0 }
  get eof(): boolean { return this.indiceAtual >= this.visiveis.length - 1 }

  async abrir(): Promise<void> { // USE tabela
    this.carregando = true; this.erro = null; this.avisar()
    try {
      this.registros = await this.conexao.get<T[]>(this.recurso!)
      this.indiceAtual = this.visiveis.length ? 0 : -1
    } catch (e) {
      this.erro = e instanceof Error ? e.message : String(e)
    } finally {
      this.carregando = false; this.avisar()
    }
  }

  primeiro() { if (this.total) this.indiceAtual = 0; this.avisar() }        // GO TOP
  ultimo() { this.indiceAtual = this.total - 1; this.avisar() }              // GO BOTTOM
  proximo() { if (!this.eof) this.indiceAtual++; this.avisar() }             // SKIP
  anterior() { if (!this.bof) this.indiceAtual--; this.avisar() }            // SKIP -1
  irPara(indice: number) {                                                   // GO recno
    if (indice >= 0 && indice < this.total) this.indiceAtual = indice
    this.avisar()
  }
  buscar(criterio: (r: T) => boolean): boolean {                             // SEEK/LOCATE
    const i = this.visiveis.findIndex(criterio)
    if (i >= 0) { this.indiceAtual = i; this.avisar(); return true }
    return false
  }
  filtrar(f: ((r: T) => boolean) | null) {                                   // SET FILTER TO
    this.filtro = f
    this.indiceAtual = this.visiveis.length ? 0 : -1
    this.avisar()
  }

  async inserir(dados: Omit<T, 'id'>): Promise<T> {                          // APPEND
    const novo = await this.conexao.post<T>(this.recurso!, dados)
    this.registros = [...this.registros, novo]
    this.buscar((r) => r.id === novo.id)
    this.avisar()
    return novo
  }
  async alterar(dados: Partial<T>): Promise<T> {                             // REPLACE
    if (!this.atual) throw new Error('Nenhum registro atual para alterar')
    const salvo = await this.conexao.put<T>(`${this.recurso}/${this.atual.id}`, dados)
    this.registros = this.registros.map((r) => (r.id === salvo.id ? salvo : r))
    this.avisar()
    return salvo
  }
  async excluir(): Promise<void> {                                           // DELETE
    if (!this.atual) throw new Error('Nenhum registro atual para excluir')
    await this.conexao.delete(`${this.recurso}/${this.atual.id}`)
    const id = this.atual.id
    this.registros = this.registros.filter((r) => r.id !== id)
    if (this.indiceAtual >= this.total) this.indiceAtual = this.total - 1
    this.avisar()
  }
}
