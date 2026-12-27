// Objeto CelulaTransferencia — trazido fiel do Motos03 (connections/TransferCell.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarCelulaTransferencia em public/app.js).
'use strict';
const PADRAO = {
  "modo": "enviar",
  "nomeConexao": "",
  "largura": 180,
  "altura": 70
};
const CelulaTransferencia = {
  nome: 'CelulaTransferencia', tipo: 'visual', origemMotos: 'connections/TransferCell.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = CelulaTransferencia.metodos.atributos(atributos);
      return { nome: 'CelulaTransferencia', titulo: a.titulo || a.nomeLoja || a.rotulo || 'CelulaTransferencia' };
    },
  },
};
module.exports = CelulaTransferencia;
