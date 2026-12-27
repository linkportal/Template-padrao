// Testes da API genérica (api/generica.cjs): health/versão/dados/
// configurar/objetos com métodos próprios. SQL e loja falsos em
// memória — nenhum banco/Worker real é tocado.
'use strict';
const assert = require('assert');
const { criarApiGenerica, criarManipuladorSite } = require('../api/generica.cjs');
const { montarWorker } = require('../api/servidor.cjs');

async function main() {
  const produtos = [
    { id: 1, nome: 'Aspirador', preco: 139.99, ativo: true },
    { id: 2, nome: 'Progressiva', preco: 89.9, ativo: true },
  ];
  const sqlFalso = async (env, query, params) => {
    if (/select 1/.test(query)) return [{ ok: 1 }];
    if (/information_schema\.columns/.test(query))
      return ['id', 'nome', 'preco', 'ativo'].map((c) => ({ column_name: c }));
    if (/from produtos/.test(query)) return produtos;
    if (/count\(\*\)/.test(query)) return [{ total: 7 }];
    throw new Error('SQL inesperado no teste: ' + query);
  };
  const mapa = new Map([['ADMIN_TOKEN', 'enc:v1:nao-importa']]);
  // Loja falsa: ADMIN_TOKEN "guardado" não descriptografa aqui; o token
  // válido vem do env, como no Worker (secret ADMIN_TOKEN).
  const loja = {
    listar: async () => new Map(mapa),
    salvar: async (env, nome, valor) => { mapa.set(nome, valor); },
  };
  const config = {
    servico: 'logzz02', versao: '0.2.0',
    tabelas: ['produtos', 'vendas'], publicas: ['produtos'],
    sqlImpl: sqlFalso, lojaConfigurar: loja,
    objetos: {
      Produtos: {
        listar: { publico: true, descricao: 'Produtos ativos',
          executar: async ({ sql, args }) => {
            const linhas = await sql('select * from produtos', []);
            return linhas.slice(0, Number(args.limite) || 100);
          } },
      },
      Vendas: {
        resumo: async ({ sql }) =>
          (await sql('select count(*)::int as total from vendas', []))[0],
      },
    },
  };
  const api = criarApiGenerica(config);
  const env = { DATABASE_URL: 'postgresql://teste', ADMIN_TOKEN: 'token-admin' };
  const req = (metodo, caminho, corpo, token) => new Request(
    'http://localhost' + caminho, { method: metodo,
      headers: { 'Content-Type': 'application/json',
        ...(token ? { 'X-Admin-Token': token } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined });

  // health/versão
  let r = await api.tratar(req('GET', '/api/health'), env);
  let d = await r.json();
  assert.strictEqual(r.status, 200);
  assert.strictEqual(d.servico, 'logzz02'); assert.strictEqual(d.versao, '0.2.0');
  r = await api.tratar(req('GET', '/api/versao'), env);
  assert.deepStrictEqual(await r.json(), { versao: '0.2.0', servico: 'logzz02' });

  // dados: pública lê, bloqueada 403, escrita sem token 401
  r = await api.tratar(req('GET', '/api/dados/produtos'), env);
  assert.strictEqual(r.status, 200); assert.strictEqual((await r.json()).length, 2);
  r = await api.tratar(req('GET', '/api/dados/configurar'), env);
  assert.strictEqual(r.status, 403);
  r = await api.tratar(req('POST', '/api/dados/produtos',
    { acao: 'insert', dados: { nome: 'X' } }), env);
  assert.strictEqual(r.status, 401);

  // configurar: estado abre sem token, sem valor; salvar exige token
  r = await api.tratar(req('GET', '/api/configurar'), env);
  d = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(d.modo, 'estado');
  assert.strictEqual(d.exigeTokenParaSalvar, true);
  assert.strictEqual(d.chaves.find((c) => c.nome === 'ADMIN_TOKEN').configurada, true);
  assert.ok(!JSON.stringify(d).includes('enc:v1'), 'valor nunca volta');
  r = await api.tratar(req('POST', '/api/configurar',
    { nome: 'PASTA_BACKUP', valor: 'C:\\Bak' }), env);
  assert.strictEqual(r.status, 401);

  // objetos: registro público, método público, método Admin, 404 claros
  r = await api.tratar(req('GET', '/api/objetos'), env);
  d = await r.json();
  assert.deepStrictEqual(d.objetos.map((o) => o.nome), ['Produtos', 'Vendas']);
  assert.strictEqual(d.objetos[0].metodos[0].rota, '/api/objeto/Produtos/listar');

  r = await api.tratar(req('POST', '/api/objeto/Produtos/listar',
    { limite: 1 }), env);
  d = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(d.resultado.length, 1);
  r = await api.tratar(req('GET', '/api/objeto/Produtos/listar?limite=2'), env);
  assert.strictEqual((await r.json()).resultado.length, 2);

  r = await api.tratar(req('POST', '/api/objeto/Vendas/resumo', {}), env);
  assert.strictEqual(r.status, 401, 'método sem publico exige token');
  r = await api.tratar(req('POST', '/api/objeto/Vendas/resumo', {},
    'token-admin'), env);
  d = await r.json();
  assert.strictEqual(r.status, 200); assert.strictEqual(d.resultado.total, 7);

  r = await api.tratar(req('POST', '/api/objeto/Nada/x', {}), env);
  assert.strictEqual(r.status, 404);
  assert.ok((await r.json()).erro.includes('Produtos'));
  r = await api.tratar(req('POST', '/api/objeto/Produtos/nada', {}), env);
  assert.strictEqual(r.status, 404);

  // site + API no mesmo endereço
  const site = criarManipuladorSite(Object.assign({}, config, {
    paginas: { index: '<h1>Logzz02</h1>', admin: '<h1>Admin</h1>',
      vendas: '<h1>Vendas</h1>' },
    rotas: { '/': 'index', '/vendas': 'vendas',
      '/admin-configuracoes.html': 'admin' },
  }));
  r = await site(req('GET', '/'), env);
  assert.ok((await r.text()).includes('Logzz02'));
  r = await site(req('GET', '/admin-configuracoes.html'), env);
  assert.ok((await r.text()).includes('Admin'));
  r = await site(req('GET', '/api/versao'), env);
  assert.strictEqual((await r.json()).servico, 'logzz02');
  r = await site(req('GET', '/nada'), env);
  assert.strictEqual(r.status, 404);

  // Worker gerado embute a genérica + objetosCodigo e responde igual
  const codigo = montarWorker({
    servico: 'logzz02', versao: '0.2.0', tabelas: ['produtos'],
    publicas: ['produtos'], paginas: { index: '<h1>Logzz02</h1>' },
    objetosCodigo: '{ Produtos: { listar: { publico: true,' +
      ' executar: async () => [{ id: 1 }] } } }',
  });
  assert.ok(codigo.includes('/api/objeto/'), 'rota de objeto no Worker');
  const fs = require('fs'); const os = require('os'); const path = require('path');
  const arq = path.join(os.tmpdir(), 'worker-generica-teste.mjs');
  fs.writeFileSync(arq, codigo);
  const worker = (await import('file://' + arq)).default;
  r = await worker.fetch(req('GET', '/api/objetos'), env);
  d = await r.json();
  assert.strictEqual(d.objetos[0].nome, 'Produtos');
  r = await worker.fetch(req('POST', '/api/objeto/Produtos/listar', {}), env);
  assert.strictEqual((await r.json()).resultado[0].id, 1);
  r = await worker.fetch(req('GET', '/'), env);
  assert.ok((await r.text()).includes('Logzz02'));

  console.log('OK — API genérica: health/versão/dados/configurar (estado');
  console.log('sem token, salvar com token), objetos com métodos próprios');
  console.log('(público/Admin/404), site+API juntos e Worker gerado.');
}
main().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
