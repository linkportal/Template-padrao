// Objeto Secao — trazido do estudo de objetos do Motos
// (Motos03/src/components/feature/SectionShell.tsx): moldura padrão
// de um "assunto" — cabeçalho com título/subtítulo/ações e duas
// visões, Indicadores (dashboard) e Grade (planilha), ou as duas
// empilhadas. No VFP05 é contêiner: hospeda o conteúdo da tela e
// troca a visão sem mexer nos objetos de dentro.
// Métodos puros aqui; visual no VFP05 (renderSecao).
'use strict';

const PADRAO = {
  titulo: 'Seção', subtitulo: '', fonteDados: '', tabela: '',
  visaoAtual: 'grade', // indicadores | grade
  empilhado: false, ocultarCabecalho: false,
};

const Secao = {
  nome: 'Secao', tipo: 'visual', tabela: '',
  atributosPadrao: PADRAO,
  metodos: {
    visoes: ['indicadores', 'grade'],
    normalizarVisao(visao) {
      return visao === 'indicadores' || visao === 'dashboard'
        ? 'indicadores' : 'grade';
    },
    alternarVisao(visaoAtual) {
      return Secao.metodos.normalizarVisao(visaoAtual) === 'grade'
        ? 'indicadores' : 'grade';
    },
    // O que mostrar: empilhado mostra os dois; senão, a visão atual.
    mostrar(atributos) {
      const a = { ...PADRAO, ...(atributos || {}) };
      if (a.empilhado) return ['indicadores', 'grade'];
      return [Secao.metodos.normalizarVisao(a.visaoAtual)];
    },
    // Indicadores simples a partir das linhas da fonte: total e
    // contagem por valor de uma coluna de estado, se houver.
    indicadores(linhas, colunaEstado) {
      const lista = linhas || [];
      const porEstado = {};
      if (colunaEstado)
        for (const l of lista) {
          const chave = String(l[colunaEstado] ?? '(vazio)');
          porEstado[chave] = (porEstado[chave] || 0) + 1;
        }
      return { total: lista.length, porEstado };
    },
  },
};

module.exports = Secao;
