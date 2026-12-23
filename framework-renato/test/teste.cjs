// Teste mínimo do framework: node test/teste.cjs
'use strict';
const assert = require('assert');
const { criarApi } = require('../api/nucleo.cjs');
const { montarWorker } = require('../api/servidor.cjs');
const { montarManifesto, compararManifestos } = require('../api/manifesto.cjs');

(async () => {
  const config = { servico: 'teste-api', versao: '9.9.9',
    tabelas: ['produtos', 'users'], publicas: ['produtos'] };
  const api = criarApi(config);
  const env = {}; // sem DATABASE_URL e sem ADMIN_TOKEN

  let r = await api.tratar(new Request('http://x/api/versao'), env);
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(await r.json(), { versao: '9.9.9', servico: 'teste-api' });

  r = await api.tratar(new Request('http://x/api/health'), env);
  const health = await r.json();
  assert.strictEqual(health.database, 'sem DATABASE_URL');
  assert.match(health.escrita, /desligada/);

  // tabela de chaves bloqueada mesmo sem banco
  r = await api.tratar(new Request('http://x/api/dados/configurar'), env);
  assert.strictEqual(r.status, 403);

  // tabela fora da lista
  r = await api.tratar(new Request('http://x/api/dados/inexistente'), env);
  assert.strictEqual(r.status, 404);

  // leitura não-pública sem token
  r = await api.tratar(new Request('http://x/api/dados/users'), env);
  assert.strictEqual(r.status, 401);

  // escrita sem ADMIN_TOKEN configurado: desligada (503)
  r = await api.tratar(new Request('http://x/api/dados/produtos', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ acao: 'insert', dados: { nome: 'x' } }),
  }), env);
  assert.strictEqual(r.status, 503);

  // Worker gerado tem sintaxe válida e carrega a configuração
  const worker = montarWorker(config);
  assert.match(worker, /teste-api/);
  new (require('vm').Script)(worker.replace('export default', 'const _default ='));
  console.log('worker gerado:', worker.length, 'bytes, sintaxe ok');

  // Manifesto / Atualizar a versão
  const local = montarManifesto('1.0.0', [
    { caminho: 'a.js', conteudo: 'aaa' }, { caminho: 'b.js', conteudo: 'bbb' }]);
  const nuvem = montarManifesto('1.0.0', [
    { caminho: 'a.js', conteudo: 'aaa' }, { caminho: 'b.js', conteudo: 'BBB' }]);
  const base = { 'a.js': local.arquivos[0].hash, 'b.js': local.arquivos[1].hash };
  const cmp = compararManifestos(local, nuvem, base);
  assert.deepStrictEqual(cmp.baixar, ['b.js']);
  assert.deepStrictEqual(cmp.iguais, ['a.js']);
  const semBase = compararManifestos(local, nuvem, {});
  assert.deepStrictEqual(semBase.conflitos, ['b.js']);

  console.log('TODOS OS TESTES PASSARAM');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
