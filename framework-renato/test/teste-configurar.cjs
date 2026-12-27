// Testes do Admin de Configurações — loja em memória + Cloudflare mock.
// Nenhum banco/Worker real é tocado.
'use strict';
const assert = require('assert');
const { criarConfigurar } = require('../api/configurar.cjs');

async function main() {
  const mapa = new Map();
  const loja = {
    listar: async () => new Map(mapa),
    salvar: async (env, nome, valor) => { mapa.set(nome, valor); },
  };
  const chamadas = [];
  const fetchMock = async (url, op) => {
    chamadas.push({ url, corpo: JSON.parse(op.body), auth: op.headers.Authorization });
    if (op.headers.Authorization.includes('token-invalido'))
      return { ok: false, status: 401, json: async () => ({ success: false, errors: [{ message: 'Invalid API Token' }] }) };
    return { ok: true, status: 200, json: async () => ({ success: true }) };
  };
  const cfg = criarConfigurar({ loja, fetchImpl: fetchMock, workerNome: 'meu-api' });
  const env = { CHAVE_INTERNA: 'chave-interna-de-teste' };
  const req = (metodo, caminho, corpo, token) => new Request('http://localhost' + caminho, {
    method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Admin-Token': token } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });

  // 1) primeira vez (sem token): lista catálogo, nada configurado, sem valores
  let r = await cfg.tratar(req('GET', '/api/configurar'), env);
  let d = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(d.modo, 'inicial');
  assert.strictEqual(d.chaves.length, 6);
  assert.ok(d.chaves.every((c) => !c.configurada && !('valor' in c)));
  assert.ok(d.chaves[0].letra === 'A' && d.chaves[3].ondePegar.includes('API Tokens'));

  // 2) salvar uma por vez; segredo guardado criptografado, não em claro
  for (const [nome, valor] of [['ADMIN_TOKEN', 'meu-token-admin'], ['DATABASE_URL', 'postgresql://u:p@host/db'],
      ['CLOUDFLARE_API_TOKEN', 'cf-token-valido'], ['CLOUDFLARE_ACCOUNT_ID', 'conta123']]) {
    r = await cfg.tratar(req('POST', '/api/configurar', { nome, valor }, 'meu-token-admin'), env);
    assert.strictEqual(r.status, 200, nome);
  }
  assert.ok(mapa.get('DATABASE_URL').startsWith('enc:v1:'), 'criptografado');
  assert.ok(!mapa.get('DATABASE_URL').includes('postgresql://'), 'sem valor em claro');
  assert.strictEqual(mapa.get('CLOUDFLARE_ACCOUNT_ID'), 'conta123', 'não-segredo em claro');

  // 3) depois do token salvo: estado abre sem token (só configurada/não,
  // sem valor) p/ a tela não pedir tudo de novo; salvar/aplicar travam
  r = await cfg.tratar(req('GET', '/api/configurar'), env);
  d = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(d.modo, 'estado');
  assert.strictEqual(d.exigeTokenParaSalvar, true);
  assert.strictEqual(d.chaves.find((c) => c.nome === 'ADMIN_TOKEN').configurada, true);
  assert.ok(!JSON.stringify(d).includes('meu-token-admin'), 'valor nunca volta');
  r = await cfg.tratar(req('GET', '/api/configurar', null, 'errado'), env);
  d = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(d.tokenValido, false);
  r = await cfg.tratar(req('POST', '/api/configurar',
    { nome: 'PASTA_BACKUP', valor: 'C:\\Bak' }), env);
  assert.strictEqual(r.status, 401, 'salvar sem token trava');
  r = await cfg.tratar(req('POST', '/api/configurar/aplicar', {}), env);
  assert.strictEqual(r.status, 401, 'aplicar sem token trava');
  r = await cfg.tratar(req('GET', '/api/configurar', null, 'meu-token-admin'), env);
  d = await r.json();
  assert.strictEqual(d.chaves.find((c) => c.nome === 'DATABASE_URL').configurada, true);
  assert.ok(!JSON.stringify(d).includes('postgresql://'), 'valor nunca volta');

  // 4) erros claros: chave desconhecida, valor vazio
  r = await cfg.tratar(req('POST', '/api/configurar', { nome: 'XYZ', valor: '1' }, 'meu-token-admin'), env);
  assert.strictEqual(r.status, 400);
  r = await cfg.tratar(req('POST', '/api/configurar', { nome: 'NEON_API_KEY', valor: ' ' }, 'meu-token-admin'), env);
  assert.strictEqual(r.status, 400);

  // 5) aplicar nas plataformas: grava os 2 secrets no Worker (mock)
  r = await cfg.tratar(req('POST', '/api/configurar/aplicar', {}, 'meu-token-admin'), env);
  d = await r.json();
  assert.strictEqual(r.status, 200, JSON.stringify(d));
  assert.deepStrictEqual(d.aplicados, ['DATABASE_URL', 'ADMIN_TOKEN']);
  assert.strictEqual(chamadas.length, 2);
  assert.ok(chamadas[0].url.includes('/accounts/conta123/workers/scripts/meu-api/secrets'));
  assert.strictEqual(chamadas[0].corpo.type, 'secret_text');

  // 6) token Cloudflare inválido: erro fixo e claro, sem vazar valor
  await cfg.tratar(req('POST', '/api/configurar', { nome: 'CLOUDFLARE_API_TOKEN', valor: 'token-invalido' }, 'meu-token-admin'), env);
  r = await cfg.tratar(req('POST', '/api/configurar/aplicar', {}, 'meu-token-admin'), env);
  d = await r.json();
  assert.strictEqual(r.status, 502);
  assert.ok(d.erro.includes('Invalid API Token') && !d.erro.includes('postgresql://'));

  console.log('OK — Admin de Configurações: listar sem valor, salvar uma por vez,');
  console.log('criptografia, estado sem token, salvar/aplicar com token,');
  console.log('aplicar (mock) e erro claro.');
}
main().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
