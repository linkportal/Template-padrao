// Objeto PainelFalhasSincronizacao — trazido fiel do Motos03 (SyncFailuresPanel.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarPainelFalhasSincronizacao em public/app.js).
'use strict';
const PADRAO = {
  "fonteDados": "",
  "tabela": "",
  "titulo": "Produtos que não foram enviados",
  "subtitulo": "",
  "maximo": 10,
  "falhas": [],
  "largura": 520,
  "altura": 260
};
const PainelFalhasSincronizacao = {
  nome: 'PainelFalhasSincronizacao', tipo: 'visual', origemMotos: 'SyncFailuresPanel.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = PainelFalhasSincronizacao.metodos.atributos(atributos);
      return { nome: 'PainelFalhasSincronizacao', titulo: a.titulo || a.nomeLoja || a.rotulo || 'PainelFalhasSincronizacao' };
    },
  },
};
module.exports = PainelFalhasSincronizacao;
