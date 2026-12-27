// Objeto SeloDepartamento — trazido fiel do Motos03 (PlatformBadge.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarSeloDepartamento em public/app.js).
'use strict';
const PADRAO = {
  "codigo": "moto",
  "tamanho": "sm",
  "departamentos": [
    [
      "moto",
      "Motos"
    ],
    [
      "bike",
      "Bikes"
    ],
    [
      "calcados",
      "Calçados"
    ],
    [
      "joias",
      "Joias"
    ],
    [
      "eroticos",
      "Íntimos"
    ],
    [
      "imoveis",
      "Imóveis"
    ],
    [
      "empilhadeiras",
      "Empilhadeiras"
    ]
  ],
  "largura": 180,
  "altura": 50
};
const SeloDepartamento = {
  nome: 'SeloDepartamento', tipo: 'visual', origemMotos: 'PlatformBadge.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = SeloDepartamento.metodos.atributos(atributos);
      return { nome: 'SeloDepartamento', titulo: a.titulo || a.nomeLoja || a.rotulo || 'SeloDepartamento' };
    },
  },
};
module.exports = SeloDepartamento;
