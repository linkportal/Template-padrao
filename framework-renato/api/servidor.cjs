// Servidor local (Node, sem dependências) + gerador do Cloudflare Worker.
// Mesmo código nos dois lados — padrão Renato: site simples + Admin de
// Configurações (A–F) + API, banco Neon Postgres.
//
// Uso num projeto:
//   const { criarServidor, montarWorker } = require('./servidor.cjs');
//   const config = { servico: 'meu-api', versao: '0.1.0',
//     tabelas: [...], publicas: [...],
//     paginas: { index: '<html>...', admin: '<html>...' } };
//   if (require.main === module) criarServidor(config, 3400).listen(...);
//   const codigoWorker = montarWorker(config); // publicar no Cloudflare
// Secrets do Worker: DATABASE_URL e ADMIN_TOKEN — aplicados pela
// automação de projeto novo / botão Aplicar nas plataformas, nunca no
// código, nunca no chat, nunca em cartão.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { criarApi } = require('./nucleo.cjs');
const { criarConfigurar, lojaSql } = require('./configurar.cjs');
const { sqlNeon } = require('./neon.cjs');

function montarManipulador(config) {
  const api = criarApi(config);
  const configurar = criarConfigurar({
    loja: lojaSql(sqlNeon), workerNome: config.servico });
  const paginas = config.paginas || {};
  return async function tratar(req, env) {
    const caminho = new URL(req.url).pathname;
    let resposta = await configurar.tratar(req, env);
    if (resposta) return resposta;
    if (caminho.startsWith('/api/')) return api.tratar(req, env);
    const html = caminho.startsWith('/admin') ? paginas.admin : paginas.index;
    if (html) return new Response(html,
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    return api.tratar(req, env);
  };
}

function criarServidor(config, porta) {
  const tratar = montarManipulador(config);
  const env = process.env; // DATABASE_URL, ADMIN_TOKEN, CHAVE_INTERNA
  const servidor = http.createServer(async (req, res) => {
    const partes = [];
    for await (const p of req) partes.push(p);
    const corpo = Buffer.concat(partes);
    const pedido = new Request('http://localhost:' + (porta || 3400) + req.url, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : corpo,
    });
    const resposta = await tratar(pedido, env);
    res.writeHead(resposta.status, Object.fromEntries(resposta.headers.entries()));
    res.end(Buffer.from(await resposta.arrayBuffer()));
  });
  return servidor;
}

// Embute um módulo .cjs do framework dentro de uma IIFE, para o Worker
// ser um arquivo só sem colisão de nomes entre os módulos.
function embutir(arquivo, retorno) {
  const codigo = fs.readFileSync(path.join(__dirname, arquivo), 'utf8')
    .replace(/if \(typeof module !== 'undefined'[\s\S]*$/, '');
  return 'const ' + retorno.nome + ' = (() => {\n' + codigo +
    '\nreturn ' + retorno.valor + ';\n})();\n';
}

// Gera o código do Worker completo: núcleo + Neon + Configurar A–F +
// páginas (site simples e Admin) embutidas + configuração do projeto.
function montarWorker(config) {
  const { paginas, ...configApi } = config;
  return '// ' + config.servico + ' Worker ' + (config.versao || '0.1.0') +
    ' — gerado pelo framework-renato (api/servidor.cjs). Não edite aqui.\n' +
    embutir('neon.cjs', { nome: '__neon', valor: '{ sqlNeon }' }) +
    embutir('configurar.cjs',
      { nome: '__configurar', valor: '{ criarConfigurar, lojaSql }' }) +
    embutir('nucleo.cjs', { nome: '__nucleo', valor: '{ criarApi }' }) +
    'const __config = ' + JSON.stringify(configApi) + ';\n' +
    'const __paginas = ' + JSON.stringify(paginas || {}) + ';\n' +
    'const __api = __nucleo.criarApi(__config);\n' +
    'const __cfg = __configurar.criarConfigurar({ loja: __configurar.lojaSql(__neon.sqlNeon), workerNome: __config.servico });\n' +
    'export default { async fetch(req, env) {\n' +
    '  const caminho = new URL(req.url).pathname;\n' +
    '  const r = await __cfg.tratar(req, env);\n' +
    '  if (r) return r;\n' +
    "  if (caminho.startsWith('/api/')) return __api.tratar(req, env);\n" +
    "  const html = caminho.startsWith('/admin') ? __paginas.admin : __paginas.index;\n" +
    "  if (html) return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });\n" +
    '  return __api.tratar(req, env);\n' +
    '} };\n';
}

module.exports = { criarServidor, montarWorker, montarManipulador };
