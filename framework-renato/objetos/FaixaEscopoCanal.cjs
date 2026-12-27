// Objeto FaixaEscopoCanal — trazido fiel do Motos03 (ChannelScopeBar.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarFaixaEscopoCanal em public/app.js).
'use strict';
const PADRAO = {
  "canalId": "",
  "canalNome": "",
  "contadores": {
    "produtos": 0,
    "categorias": 0,
    "contatos": 0,
    "pedidos": 0,
    "conversas": 0
  },
  "rotuloLimpar": "Ver todos os canais",
  "largura": 560,
  "altura": 70
};
const FaixaEscopoCanal = {
  nome: 'FaixaEscopoCanal', tipo: 'visual', origemMotos: 'ChannelScopeBar.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = FaixaEscopoCanal.metodos.atributos(atributos);
      return { nome: 'FaixaEscopoCanal', titulo: a.titulo || a.nomeLoja || a.rotulo || 'FaixaEscopoCanal' };
    },
  },
};
module.exports = FaixaEscopoCanal;
