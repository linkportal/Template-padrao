// Objeto ProtecaoAdmin — trazido fiel do Motos03 (AdminGuard.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarProtecaoAdmin em public/app.js).
'use strict';
const PADRAO = {
  "rotaLogin": "/auth",
  "exigirAdmin": true,
  "estado": "liberado",
  "textoCarregando": "Verificando permissões...",
  "tituloNegado": "Acesso Restrito",
  "mensagemNegado": "Esta área é exclusiva para administradores. Se você acredita que deveria ter acesso, entre em contato com o administrador do sistema.",
  "rotuloVoltar": "Voltar",
  "largura": 380,
  "altura": 200
};
const ProtecaoAdmin = {
  nome: 'ProtecaoAdmin', tipo: 'estrutura', origemMotos: 'AdminGuard.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = ProtecaoAdmin.metodos.atributos(atributos);
      return { nome: 'ProtecaoAdmin', titulo: a.titulo || a.nomeLoja || a.rotulo || 'ProtecaoAdmin' };
    },
  },
};
module.exports = ProtecaoAdmin;
