// Servidor local (Node, sem dependências) + gerador do Cloudflare Worker.
// Mesmo núcleo (api/nucleo.cjs) nos dois lados — padrão Kaiross01/VFP05/Motos03.
//
// Uso num projeto:
//   const { criarServidor, montarWorker } = require('./servidor.cjs');
//   const config = { servico: 'meu-api', versao: '0.1.0',
//     tabelas: [...], publicas: [...] };
//   if (require.main === module) criarServidor(config, 3400).listen(...);
//   const codigoWorker = montarWorker(config); // publicar no Cloudflare
// Secrets do Worker: DATABASE_URL e ADMIN_TOKEN, cadastrados na tela do
// Cloudflare pelo Renato — nunca no código, nunca no chat.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { criarApi } = require('./nucleo.cjs');

function criarServidor(config, porta) {
  const api = criarApi(config);
  const env = { DATABASE_URL: process.env.DATABASE_URL, ADMIN_TOKEN: process.env.ADMIN_TOKEN };
  const servidor = http.createServer(async (req, res) => {
    const partes = [];
    for await (const p of req) partes.push(p);
    const corpo = Buffer.concat(partes);
    const pedido = new Request('http://localhost:' + porta + req.url, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : corpo,
    });
    const resposta = await api.tratar(pedido, env);
    res.writeHead(resposta.status, Object.fromEntries(resposta.headers.entries()));
    res.end(Buffer.from(await resposta.arrayBuffer()));
  });
  servidor.api = api;
  return servidor;
}

// Gera o código do Worker: núcleo embutido + configuração do projeto.
function montarWorker(config) {
  const nucleo = fs.readFileSync(path.join(__dirname, 'nucleo.cjs'), 'utf8')
    .replace(/if \(typeof module !== 'undefined'[\s\S]*$/, '');
  return '// ' + config.servico + ' Worker ' + (config.versao || '0.1.0') +
    ' — gerado pelo framework-renato (api/servidor.cjs). Não edite aqui.\n' +
    nucleo +
    '\nconst api = criarApi(' + JSON.stringify(config) + ');\n' +
    'export default { fetch: (req, env) => api.tratar(req, env) };\n';
}

module.exports = { criarServidor, montarWorker };
