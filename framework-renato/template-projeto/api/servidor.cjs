// Projeto novo no padrão Renato: site simples + Admin de Configurações.
// Copie esta pasta, troque nome/versão/tabelas e rode: node api/servidor.cjs
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { criarApi } = require('../../api/nucleo.cjs');
const { criarConfigurar, lojaSql } = require('../../api/configurar.cjs');
const { sqlNeon } = require('../../api/neon.cjs');

const config = {
  servico: 'meu-projeto-api',       // nome do Worker no Cloudflare
  versao: '0.1.0',
  tabelas: ['produtos', 'categorias', 'settings'],
  publicas: ['produtos', 'categorias', 'settings'],
};
const api = criarApi(config);
const configurar = criarConfigurar({ loja: lojaSql(sqlNeon), workerNome: config.servico });
const env = process.env; // DATABASE_URL, ADMIN_TOKEN, CHAVE_INTERNA vêm do ambiente/secret

const porta = process.env.PORT || 3400;
http.createServer(async (req, res) => {
  const partes = [];
  for await (const p of req) partes.push(p);
  const pedido = new Request('http://localhost:' + porta + req.url, {
    method: req.method, headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(partes),
  });
  let resposta = await configurar.tratar(pedido, env);
  if (!resposta && req.url.startsWith('/api/')) resposta = await api.tratar(pedido, env);
  if (!resposta) { // site simples + admin
    const arquivo = req.url.startsWith('/admin') ? 'admin.html' : 'index.html';
    const html = fs.readFileSync(path.join(__dirname, '..', 'public', arquivo), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(html);
  }
  res.writeHead(resposta.status, Object.fromEntries(resposta.headers.entries()));
  res.end(Buffer.from(await resposta.arrayBuffer()));
}).listen(porta, () => console.log(config.servico + ' em http://localhost:' + porta + ' — Admin em /admin'));
