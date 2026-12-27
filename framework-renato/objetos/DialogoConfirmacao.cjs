// Objeto DialogoConfirmacao — trazido fiel do Motos03 (ConfirmDialog.tsx).
// Comportamento igual ao original; só a ligação de dados adapta.
// Visual/executor no VFP05 (executarDialogoConfirmacao em public/app.js).
'use strict';
const PADRAO = {
  "titulo": "Excluir registro?",
  "mensagem": "Esta ação não pode ser desfeita.",
  "rotuloConfirmar": "Confirmar",
  "rotuloCancelar": "Cancelar",
  "perigo": true,
  "ocupado": false,
  "textoOcupado": "Processando...",
  "largura": 360,
  "altura": 190
};
const DialogoConfirmacao = {
  nome: 'DialogoConfirmacao', tipo: 'visual', origemMotos: 'ConfirmDialog.tsx',
  atributosPadrao: PADRAO,
  // O objeto faz a chamada da API: a tela só coloca o objeto.
  api: {
    listar: (tabela) => '/api/dados/' + encodeURIComponent(tabela) + '?limite=100',
    salvar: (tabela, id) => '/api/dados/' + encodeURIComponent(tabela) + (id ? '/' + encodeURIComponent(id) : ''),
  },
  metodos: {
    atributos(atributos) { return { ...PADRAO, ...(atributos || {}) }; },
    resumo(atributos) {
      const a = DialogoConfirmacao.metodos.atributos(atributos);
      return { nome: 'DialogoConfirmacao', titulo: a.titulo || a.nomeLoja || a.rotulo || 'DialogoConfirmacao' };
    },
  },
};
module.exports = DialogoConfirmacao;
