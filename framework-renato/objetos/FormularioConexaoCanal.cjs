// Objeto FormularioConexaoCanal — trazido fiel do Motos03 (connections/ConnectionFormModal.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarFormularioConexaoCanal em public/app.js).
'use strict';
const PADRAO = {
  "fonteDados": "",
  "tabela": "channel_sites",
  "titulo": "Conexão de canal",
  "tipoCanal": "venda",
  "canal": "",
  "nomeSite": "",
  "enderecoSite": "",
  "idSite": "",
  "ativo": true,
  "largura": 480,
  "altura": 360
};
const FormularioConexaoCanal = {
  nome: 'FormularioConexaoCanal', tipo: 'visual', origemMotos: 'connections/ConnectionFormModal.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = FormularioConexaoCanal.metodos.atributos(atributos);
      return { nome: 'FormularioConexaoCanal', titulo: a.titulo || a.nomeLoja || a.rotulo || 'FormularioConexaoCanal' };
    },
  },
};
module.exports = FormularioConexaoCanal;
