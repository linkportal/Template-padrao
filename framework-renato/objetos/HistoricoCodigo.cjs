// Objeto HistoricoCodigo — trazido fiel do Motos03 (connections/CodeHistoryModal.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarHistoricoCodigo em public/app.js).
'use strict';
const PADRAO = {
  "fonteDados": "",
  "tabela": "channel_site_code_versions",
  "titulo": "Histórico de código",
  "largura": 520,
  "altura": 280
};
const HistoricoCodigo = {
  nome: 'HistoricoCodigo', tipo: 'visual', origemMotos: 'connections/CodeHistoryModal.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = HistoricoCodigo.metodos.atributos(atributos);
      return { nome: 'HistoricoCodigo', titulo: a.titulo || a.nomeLoja || a.rotulo || 'HistoricoCodigo' };
    },
  },
};
module.exports = HistoricoCodigo;
