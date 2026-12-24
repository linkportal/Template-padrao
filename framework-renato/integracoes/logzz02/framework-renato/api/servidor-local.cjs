// Servidor local do Admin de Configuracoes — Logzz02 (padrao Renato).
// Uso na sua maquina, dentro da pasta do projeto:
//   set DATABASE_URL=...   (endereco do banco Neon Logzz; nunca no codigo)
//   node framework-renato/api/servidor-local.cjs
// Depois abra http://localhost:3402/admin-configuracoes.html
// As chaves A-F sao salvas na tabela Configurar do projeto Neon Logzz.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { criarConfigurar, lojaSql } = require('./configurar.cjs');
const { sqlNeon } = require('./neon.cjs');

const configurar = criarConfigurar({ loja: lojaSql(sqlNeon), workerNome: 'logzz02-api' });
const env = process.env; // DATABASE_URL, ADMIN_TOKEN, CHAVE_INTERNA do ambiente
const porta = process.env.PORT || 3402;
const pagina = path.join(__dirname, '..', '..', 'admin-configuracoes.html');

http.createServer(async (req, res) => {
  const partes = [];
  for await (const p of req) partes.push(p);
  const pedido = new Request('http://localhost:' + porta + req.url, {
    method: req.method, headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(partes),
  });
  let resposta = await configurar.tratar(pedido, env);
  if (!resposta && req.url.startsWith('/api/')) {
    resposta = new Response(JSON.stringify({ erro: 'Rota nao encontrada' }),
      { status: 404, headers: { 'Content-Type': 'application/json' } });
  }
  if (!resposta) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(pagina, 'utf8'));
  }
  res.writeHead(resposta.status, Object.fromEntries(resposta.headers.entries()));
  res.end(Buffer.from(await resposta.arrayBuffer()));
}).listen(porta, () => console.log('Logzz02 Configuracoes em http://localhost:' + porta + '/admin-configuracoes.html'));
