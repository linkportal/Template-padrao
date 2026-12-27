// Objeto RodapeLoja — trazido fiel do Motos03 (Footer.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarRodapeLoja em public/app.js).
'use strict';
const PADRAO = {
  "nomeLoja": "E-MotoStore",
  "descricao": "Sua loja de motos elétricas e mobilidade.",
  "categorias": [
    "Motos Elétricas",
    "Bikes",
    "Acessórios"
  ],
  "email": "contato@emotostore.com.br",
  "telefone": "",
  "endereco": "",
  "largura": 720,
  "altura": 240
};
const RodapeLoja = {
  nome: 'RodapeLoja', tipo: 'visual', origemMotos: 'Footer.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = RodapeLoja.metodos.atributos(atributos);
      return { nome: 'RodapeLoja', titulo: a.titulo || a.nomeLoja || a.rotulo || 'RodapeLoja' };
    },
  },
};
module.exports = RodapeLoja;
