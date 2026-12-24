// Objeto GridEditavel — trazido do estudo de objetos do Motos
// (Motos03/src/components/feature/DataTable.tsx, a planilha mais
// completa: variante simples/detalhe expansível, busca, ordenação,
// paginação e Grade/Cartão). No VFP05 ganha o que o nome pede e o
// original não tinha: edição inline da célula gravando na tabela,
// seleção múltipla com ações em lote (excluir selecionados).
// Aqui ficam os métodos puros; a parte visual mora no VFP05
// (executarGridEditavel em public/app.js).
'use strict';

const PADRAO = {
  titulo: 'Registros', fonteDados: '', tabela: '', colunas: [],
  variante: 'detalhe', // simples | detalhe (painel abaixo da linha)
  editavel: true, selecaoMultipla: true,
  linhasPorPagina: 25, modo: 'grade',
};

function comparar(a, b) {
  const vazioA = a === null || a === undefined || a === '';
  const vazioB = b === null || b === undefined || b === '';
  if (vazioA && vazioB) return 0;
  if (vazioA) return 1;
  if (vazioB) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
}

const GridEditavel = {
  nome: 'GridEditavel', tipo: 'visual', tabela: '',
  atributosPadrao: PADRAO,
  metodos: {
    ordenar(linhas, coluna, direcao) {
      const sinal = direcao === 'desc' ? -1 : 1;
      return [...linhas].sort((x, y) => sinal * comparar(x[coluna], y[coluna]));
    },
    buscar(linhas, colunas, texto) {
      const q = String(texto || '').trim().toLowerCase();
      if (!q) return [...linhas];
      return linhas.filter((l) => colunas.some((c) =>
        String(l[c] ?? '').toLowerCase().includes(q)));
    },
    paginar(linhas, pagina, porPagina) {
      const tamanho = porPagina === undefined ? PADRAO.linhasPorPagina : porPagina;
      if (!tamanho) return { linhas: [...linhas], pagina: 0, totalPaginas: 1, inicio: 0 };
      const totalPaginas = Math.max(1, Math.ceil(linhas.length / tamanho));
      const atual = Math.max(0, Math.min(pagina || 0, totalPaginas - 1));
      const inicio = atual * tamanho;
      return { linhas: linhas.slice(inicio, inicio + tamanho),
        pagina: atual, totalPaginas, inicio };
    },
    processar(linhas, opcoes) {
      const o = { ...PADRAO, ...(opcoes || {}) };
      const colunas = o.colunas && o.colunas.length
        ? o.colunas : (linhas[0] ? Object.keys(linhas[0]) : []);
      let resultado = GridEditavel.metodos.buscar(linhas, colunas, o.buscaTexto);
      if (o.ordenarPor) resultado = GridEditavel.metodos.ordenar(resultado, o.ordenarPor, o.direcao);
      return { colunas, total: resultado.length,
        ...GridEditavel.metodos.paginar(resultado, o.pagina, o.linhasPorPagina) };
    },
    // Seleção múltipla: alterna um id no conjunto, devolve novo array.
    alternarSelecao(selecionados, id) {
      const conjunto = new Set((selecionados || []).map(String));
      const chave = String(id);
      if (conjunto.has(chave)) conjunto.delete(chave); else conjunto.add(chave);
      return [...conjunto];
    },
    selecionarPagina(selecionados, linhasPagina) {
      const conjunto = new Set((selecionados || []).map(String));
      for (const l of linhasPagina || []) conjunto.add(String(l.id));
      return [...conjunto];
    },
    // Edição inline: valida e aplica numa cópia da linha. id e colunas
    // gerenciadas (criado_em/atualizado_em) não editam.
    validarEdicao(coluna, valor) {
      if (!coluna || coluna === 'id') return 'a coluna id não é editável';
      if (['criado_em', 'atualizado_em'].includes(coluna))
        return 'a coluna ' + coluna + ' é gerenciada pelo banco';
      return '';
    },
    aplicarEdicao(linhas, id, coluna, valor) {
      const erro = GridEditavel.metodos.validarEdicao(coluna, valor);
      if (erro) throw new Error(erro);
      return linhas.map((l) => String(l.id) === String(id)
        ? { ...l, [coluna]: valor } : l);
    },
  },
};

module.exports = GridEditavel;
