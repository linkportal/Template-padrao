// Objeto Grid — trazido do estudo de objetos do Motos
// (Motos03/src/components/feature/Grid.tsx, "Objeto Grid — componente
// padrão de planilha do sistema", o mesmo do Admin → Banco de Dados).
// No VFP05 é objeto visual completo: paleta, desenhar, inspetor e
// executar com dados reais. A tela Projetos do VFP05 é renderizada
// pelo próprio Grid (dogfooding), para o Renato usar e sugerir
// melhorias no objeto de verdade.
// MÉTODO (corrigido em 24/12/2026 a pedido do Renato): objeto trazido
// = comportamento FIEL ao original, adaptando só a ligação de dados.
// A primeira versão foi port parcial/reimplementação e perdeu a
// moldura de altura exata (useFitHeight), densidades, folha de
// edição, paginação completa e o cartão automático; tudo trazido
// na 1.6.1, diferença a diferença (docs/OBJETOS-DO-MOTOS.md).
// Aqui ficam os métodos puros (ordenar, buscar, paginar) no mesmo
// padrão dos outros objetos; a parte visual mora no VFP05
// (renderGridObjeto em public/app.js).
'use strict';

const PADRAO = {
  titulo: 'Registros', fonteDados: '', tabela: '', colunas: [],
  busca: true, paginacao: true, linhasPorPagina: 25, indice: true,
  modo: 'grade', // grade | cartao
  // Fiéis ao Grid.tsx original (1.6.1):
  densidade: 'compact', // ultra | compact | normal
  folhaEdicao: true, listrado: true, bordas: true,
};

function comparar(a, b) {
  const vazioA = a === null || a === undefined || a === '';
  const vazioB = b === null || b === undefined || b === '';
  if (vazioA && vazioB) return 0;
  if (vazioA) return 1; // vazio por último
  if (vazioB) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
}

const Grid = {
  nome: 'Grid', tipo: 'visual', tabela: '',
  atributosPadrao: PADRAO,
  metodos: {
    // Ordena clicando no nome da coluna; clique de novo inverte.
    ordenar(linhas, coluna, direcao) {
      const sinal = direcao === 'desc' ? -1 : 1;
      return [...linhas].sort((x, y) => sinal * comparar(x[coluna], y[coluna]));
    },
    // Busca em todas as colunas mostradas.
    buscar(linhas, colunas, texto) {
      const q = String(texto || '').trim().toLowerCase();
      if (!q) return [...linhas];
      return linhas.filter((l) => colunas.some((c) =>
        String(l[c] ?? '').toLowerCase().includes(q)));
    },
    // Página atual (25 por página no Motos e aqui).
    paginar(linhas, pagina, porPagina) {
      const tamanho = porPagina === undefined ? PADRAO.linhasPorPagina : porPagina;
      if (!tamanho) return { linhas: [...linhas], pagina: 0, totalPaginas: 1, inicio: 0 };
      const totalPaginas = Math.max(1, Math.ceil(linhas.length / tamanho));
      const atual = Math.max(0, Math.min(pagina || 0, totalPaginas - 1));
      const inicio = atual * tamanho;
      return { linhas: linhas.slice(inicio, inicio + tamanho),
        pagina: atual, totalPaginas, inicio };
    },
    // Processa busca + ordenação + paginação de uma vez.
    processar(linhas, opcoes) {
      const o = { ...PADRAO, ...(opcoes || {}) };
      const colunas = o.colunas && o.colunas.length
        ? o.colunas : (linhas[0] ? Object.keys(linhas[0]) : []);
      let resultado = Grid.metodos.buscar(linhas, colunas, o.buscaTexto);
      if (o.ordenarPor) resultado = Grid.metodos.ordenar(resultado, o.ordenarPor, o.direcao);
      return { colunas, total: resultado.length,
        ...Grid.metodos.paginar(resultado, o.pagina,
          o.paginacao === false ? 0 : o.linhasPorPagina) };
    },
  },
};

module.exports = Grid;
