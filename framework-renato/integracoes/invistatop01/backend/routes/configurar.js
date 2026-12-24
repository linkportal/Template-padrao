// Rota /api/configurar do InvistaTop01 — Admin de Configuracoes (padrao Renato).
// Liga o Express existente ao framework-renato: as chaves A-F ficam na
// tabela Configurar do projeto Neon invista-top, valor nunca volta na tela.
// Precisa de DATABASE_URL (e CHAVE_INTERNA p/ criptografar) no ambiente/.env
// do backend — nunca no codigo, nunca no chat.
'use strict';
const express = require('express');
const { criarConfigurar, lojaSql } = require('../../framework-renato/api/configurar.cjs');
const { sqlNeon } = require('../../framework-renato/api/neon.cjs');

const configurar = criarConfigurar({ loja: lojaSql(sqlNeon), workerNome: 'invistatop01-api' });
const router = express.Router();

router.all('*', async (req, res) => {
  const pedido = new Request('http://localhost/api/configurar' + (req.url === '/' ? '' : req.url), {
    method: req.method,
    headers: req.headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body || {}),
  });
  const resposta = await configurar.tratar(pedido, process.env);
  if (!resposta) return res.status(404).json({ erro: 'Rota nao encontrada' });
  res.status(resposta.status);
  resposta.headers.forEach((v, k) => res.setHeader(k, v));
  res.send(Buffer.from(await resposta.arrayBuffer()));
});

module.exports = router;
