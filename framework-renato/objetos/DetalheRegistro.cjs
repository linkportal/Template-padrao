// Objeto DetalheRegistro — trazido do estudo de objetos do Motos
// (Motos03/src/components/feature/DetailPanel.tsx: DetailGrid,
// DetailCard, DetailLabel, DetailRow, DetailSummary, PanelFooter).
// Painel de detalhe do registro selecionado: cabeçalho com título,
// selo de status e total em destaque + grade de cartões de campo.
// Só apresentação: quem grava é a tela (caixas ligadas/Novo/Salvar).
// Métodos puros aqui; visual no VFP05 (renderDetalheRegistro).
'use strict';

const PADRAO = {
  titulo: 'Detalhe do registro', fonteDados: '', tabela: '',
  colunas: [], colunasGrade: 4,
  campoTitulo: 'nome', campoBadge: '', campoTotal: '',
};

const rotulo = (coluna) => String(coluna || '')
  .replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const DetalheRegistro = {
  nome: 'DetalheRegistro', tipo: 'visual', tabela: '',
  atributosPadrao: PADRAO,
  metodos: {
    // Linhas rótulo:valor do registro, na ordem das colunas pedidas
    // (ou de todas as chaves do registro, sem as internas _*).
    linhas(registro, colunas) {
      const r = registro || {};
      const cols = colunas && colunas.length
        ? colunas : Object.keys(r).filter((c) => !c.startsWith('_'));
      return cols.map((c) => ({ campo: c, rotulo: rotulo(c),
        valor: r[c] === null || r[c] === undefined ? '' : String(r[c]) }));
    },
    // Agrupa as linhas em cartões de N campos (grade do DetailGrid).
    grupos(registro, colunas, porCartao) {
      const linhas = DetalheRegistro.metodos.linhas(registro, colunas);
      const tamanho = Math.max(1, Number(porCartao) || 4);
      const grupos = [];
      for (let i = 0; i < linhas.length; i += tamanho)
        grupos.push(linhas.slice(i, i + tamanho));
      return grupos;
    },
    // Cabeçalho resumido (DetailSummary): título, selo e total.
    resumo(registro, atributos) {
      const a = { ...PADRAO, ...(atributos || {}) };
      const r = registro || {};
      return {
        titulo: String(r[a.campoTitulo] ?? r.nome ?? r.id ?? a.titulo),
        badge: a.campoBadge ? String(r[a.campoBadge] ?? '') : '',
        total: a.campoTotal && r[a.campoTotal] !== undefined
          ? String(r[a.campoTotal]) : '',
      };
    },
  },
};

module.exports = DetalheRegistro;
