// Objeto MidiaCapaLoja — trazido fiel do Motos03 (StoreHeroMedia.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarMidiaCapaLoja em public/app.js).
'use strict';
const PADRAO = {
  "nomeLoja": "E-MotoStore",
  "imagemPadrao": "",
  "capaUrl": "",
  "videoUrl": "",
  "textoAlternativo": "vitrine",
  "largura": 520,
  "altura": 240
};
const MidiaCapaLoja = {
  nome: 'MidiaCapaLoja', tipo: 'visual', origemMotos: 'StoreHeroMedia.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = MidiaCapaLoja.metodos.atributos(atributos);
      return { nome: 'MidiaCapaLoja', titulo: a.titulo || a.nomeLoja || a.rotulo || 'MidiaCapaLoja' };
    },
  },
};
module.exports = MidiaCapaLoja;
