// Projeto: configuracao central do aplicativo.
// Equivale ao projeto (.PJX) do Visual FoxPro e ao .VBP do Visual Basic:
// um objeto unico que guarda nome, porta, endereco da API e tabelas abertas.
import { Conexao } from './Conexao'
import type { Tabela } from './Tabela'

export interface ConfigProjeto {
  nome: string
  porta?: number
  apiBase?: string
}

export class Projeto {
  readonly nome: string
  readonly porta: number
  readonly conexao: Conexao
  // DataEnvironment do VFP: conjunto de tabelas abertas do projeto.
  readonly tabelas = new Map<string, Tabela<any>>()

  constructor(config: ConfigProjeto) {
    this.nome = config.nome
    this.porta = config.porta ?? 3400
    this.conexao = new Conexao(config.apiBase)
  }

  abrirTabela<T extends { id: number | string }>(tabela: Tabela<T>): Tabela<T> {
    this.tabelas.set(tabela.nome, tabela)
    return tabela
  }

  tabela<T extends { id: number | string }>(nome: string): Tabela<T> {
    const t = this.tabelas.get(nome)
    if (!t) throw new Error(`Tabela nao aberta no projeto: ${nome}`)
    return t as Tabela<T>
  }
}
