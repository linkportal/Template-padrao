// Objeto FiltroDepartamento — trazido fiel do Motos03 (PlatformFilter.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarFiltroDepartamento em public/app.js).
'use strict';
const PADRAO = {
  "valor": "all",
  "rotuloTodos": "Todos os departamentos",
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
  "largura": 260,
  "altura": 60
};
const FiltroDepartamento = {
  nome: 'FiltroDepartamento', tipo: 'visual', origemMotos: 'PlatformFilter.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = FiltroDepartamento.metodos.atributos(atributos);
      return { nome: 'FiltroDepartamento', titulo: a.titulo || a.nomeLoja || a.rotulo || 'FiltroDepartamento' };
    },
  },
};
module.exports = FiltroDepartamento;
