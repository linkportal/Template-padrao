// Objeto MolduraAdmin — trazido fiel do Motos03 (AdminLayout.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarMolduraAdmin em public/app.js).
'use strict';
const PADRAO = {
  "titulo": "Painel Administrativo",
  "nomeLoja": "E-MotoStore",
  "grupos": [
    [
      "Vendas",
      [
        "Dashboard",
        "Pedidos",
        "Clientes"
      ]
    ],
    [
      "Cadastros",
      [
        "Produtos",
        "Categorias",
        "Cupons de desconto"
      ]
    ],
    [
      "Canais",
      [
        "Canais",
        "Conexões",
        "Histórico de Sincronização"
      ]
    ],
    [
      "Marketing",
      [
        "SEO e GEO",
        "Programa de indicação",
        "Criar Postagens"
      ]
    ],
    [
      "CRM",
      [
        "Inbox",
        "WhatsApp",
        "Contatos",
        "Pipeline",
        "Tarefas"
      ]
    ],
    [
      "Financeiro",
      [
        "Dashboard Financeiro",
        "Contas a Receber",
        "Contas a Pagar"
      ]
    ],
    [
      "Compras",
      [
        "Central de Automações",
        "Compras",
        "Fornecedores"
      ]
    ]
  ],
  "ativo": "Dashboard",
  "largura": 560,
  "altura": 360
};
const MolduraAdmin = {
  nome: 'MolduraAdmin', tipo: 'visual', origemMotos: 'AdminLayout.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = MolduraAdmin.metodos.atributos(atributos);
      return { nome: 'MolduraAdmin', titulo: a.titulo || a.nomeLoja || a.rotulo || 'MolduraAdmin' };
    },
  },
};
module.exports = MolduraAdmin;
