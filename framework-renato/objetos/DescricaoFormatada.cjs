// Objeto DescricaoFormatada — trazido fiel do Motos03 (RichDescription.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarDescricaoFormatada em public/app.js).
'use strict';
const PADRAO = {
  "fonteDados": "",
  "tabela": "",
  "campoTexto": "descricao",
  "texto": "",
  "textoVazio": "Sem descrição cadastrada.",
  "largura": 420,
  "altura": 160
};
const DescricaoFormatada = {
  nome: 'DescricaoFormatada', tipo: 'visual', origemMotos: 'RichDescription.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = DescricaoFormatada.metodos.atributos(atributos);
      return { nome: 'DescricaoFormatada', titulo: a.titulo || a.nomeLoja || a.rotulo || 'DescricaoFormatada' };
    },
  },
};
module.exports = DescricaoFormatada;
