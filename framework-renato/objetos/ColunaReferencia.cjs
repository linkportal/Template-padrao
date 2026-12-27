// Objeto ColunaReferencia — trazido fiel do Motos03 (RefColumn.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarColunaReferencia em public/app.js).
'use strict';
const PADRAO = {
  "fonteDados": "",
  "tabela": "",
  "campoId": "id",
  "rotulo": "Ref",
  "prefixo": "#",
  "textoVazio": "—",
  "largura": 160,
  "altura": 60
};
const ColunaReferencia = {
  nome: 'ColunaReferencia', tipo: 'visual', origemMotos: 'RefColumn.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = ColunaReferencia.metodos.atributos(atributos);
      return { nome: 'ColunaReferencia', titulo: a.titulo || a.nomeLoja || a.rotulo || 'ColunaReferencia' };
    },
  },
};
module.exports = ColunaReferencia;
