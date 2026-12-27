// Objeto BarraNavegacao — trazido fiel do Motos03 (Navbar.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarBarraNavegacao em public/app.js).
'use strict';
const PADRAO = {
  "nomeLoja": "E-MotoStore",
  "links": [
    [
      "Início",
      "/"
    ],
    [
      "Modelos",
      "/produtos"
    ],
    [
      "Ofertas",
      "/#ofertas"
    ]
  ],
  "departamento": "moto",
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
  "itensCarrinho": 0,
  "mostrarPainel": true,
  "usuario": "",
  "largura": 720,
  "altura": 90
};
const BarraNavegacao = {
  nome: 'BarraNavegacao', tipo: 'visual', origemMotos: 'Navbar.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = BarraNavegacao.metodos.atributos(atributos);
      return { nome: 'BarraNavegacao', titulo: a.titulo || a.nomeLoja || a.rotulo || 'BarraNavegacao' };
    },
  },
};
module.exports = BarraNavegacao;
