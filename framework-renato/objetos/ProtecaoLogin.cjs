// Objeto ProtecaoLogin — trazido fiel do Motos03 (AuthGuard.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarProtecaoLogin em public/app.js).
'use strict';
const PADRAO = {
  "rotaLogin": "/auth",
  "estado": "liberado",
  "textoCarregando": "Carregando...",
  "largura": 340,
  "altura": 140
};
const ProtecaoLogin = {
  nome: 'ProtecaoLogin', tipo: 'estrutura', origemMotos: 'AuthGuard.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = ProtecaoLogin.metodos.atributos(atributos);
      return { nome: 'ProtecaoLogin', titulo: a.titulo || a.nomeLoja || a.rotulo || 'ProtecaoLogin' };
    },
  },
};
module.exports = ProtecaoLogin;
