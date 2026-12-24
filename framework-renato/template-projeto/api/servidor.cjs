// Projeto no padrão Renato: site simples + Admin de Configurações.
// Nasce completo pela automação do framework-renato
// (ferramentas/criar-projeto.cjs): Neon próprio, configurar A–F
// preenchida, repo, Worker publicado com secrets, registro no VFP05.
// Rodar local: node api/servidor.cjs  (DATABASE_URL/ADMIN_TOKEN no
// ambiente; nunca no código, nunca no chat)
'use strict';
const fs = require('fs');
const path = require('path');
const { criarServidor } = require('./servidor-framework.cjs');

const config = {
  servico: 'meu-projeto-api',       // nome do Worker no Cloudflare
  versao: '0.1.0',
  tabelas: ['produtos', 'categorias', 'settings'],
  publicas: ['produtos', 'categorias', 'settings'],
  paginas: {
    index: fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8'),
    admin: fs.readFileSync(path.join(__dirname, '..', 'public', 'admin.html'), 'utf8'),
  },
};

if (require.main === module) {
  const porta = process.env.PORT || 3400;
  criarServidor(config, porta).listen(porta, () =>
    console.log(config.servico + ' em http://localhost:' + porta + ' — Admin em /admin'));
}
module.exports = { config };
