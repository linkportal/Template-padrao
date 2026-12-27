// Objeto FormularioPedidoCompra — trazido fiel do Motos03 (PurchaseOrderFormSection.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarFormularioPedidoCompra em public/app.js).
'use strict';
const PADRAO = {
  "fonteDados": "",
  "tabela": "purchase_orders",
  "titulo": "Pedido de Compra",
  "moeda": "BRL",
  "largura": 640,
  "altura": 420
};
const FormularioPedidoCompra = {
  nome: 'FormularioPedidoCompra', tipo: 'visual', origemMotos: 'PurchaseOrderFormSection.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = FormularioPedidoCompra.metodos.atributos(atributos);
      return { nome: 'FormularioPedidoCompra', titulo: a.titulo || a.nomeLoja || a.rotulo || 'FormularioPedidoCompra' };
    },
  },
};
module.exports = FormularioPedidoCompra;
