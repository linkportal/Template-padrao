// Teste dos objetos Deploy/Espacos/Conexao/Segredos com SQL falso em
// memória (nenhum banco real, nenhum valor real de chave).
'use strict';
const assert = require('assert');
const Deploy = require('../objetos/Deploy.cjs');
const Espacos = require('../objetos/Espacos.cjs');
const Conexao = require('../objetos/Conexao.cjs');
const Segredos = require('../objetos/Segredos.cjs');
const GridEditavel = require('../objetos/GridEditavel.cjs');
const DetalheRegistro = require('../objetos/DetalheRegistro.cjs');
const Secao = require('../objetos/Secao.cjs');
const ImportarCsv = require('../objetos/ImportarCsv.cjs');
const CartaoProduto = require('../objetos/CartaoProduto.cjs');

function sqlFalso() {
  const tabelas = { projetos: [{ id: 1, nome: 'Teste' }], deploy: [],
    espacos: [], conexao: [], segredos: [] };
  let seq = 0;
  const projetar = (linha, colunas) => Object.fromEntries(
    colunas.split(',').map((c) => c.trim()).map((c) => [c, linha[c] ?? null]));
  return async (query, params = []) => {
    let m;
    if (/FROM projetos WHERE id=/.test(query))
      return tabelas.projetos.filter((p) => p.id === params[0]);
    if ((m = query.match(/INSERT INTO "(\w+)" \(([^)]+)\) VALUES \([^)]+\) RETURNING (.+)$/))) {
      const cols = m[2].split(',').map((c) => c.trim().replace(/"/g, ''));
      const linha = { id: ++seq, criado_em: 'agora', atualizado_em: 'agora',
        publicado_em: null };
      cols.forEach((c, i) => { linha[c] = params[i]; });
      tabelas[m[1]].push(linha);
      return [projetar(linha, m[3])];
    }
    if ((m = query.match(/UPDATE "(\w+)" SET (.+), atualizado_em=now\(\) WHERE id=\$\d+ RETURNING (.+)$/))) {
      const sets = m[2].split(',').map((s) => s.trim().match(/"(\w+)"=\$(\d+)/));
      const linha = tabelas[m[1]].find((l) => l.id === params[params.length - 1]);
      if (!linha) return [];
      for (const [, col, idx] of sets) linha[col] = params[Number(idx) - 1];
      return [projetar(linha, m[3])];
    }
    if (/^UPDATE deploy SET publicado_em/.test(query)) return [];
    if ((m = query.match(/DELETE FROM "(\w+)" WHERE id=\$1/))) {
      const i = tabelas[m[1]].findIndex((l) => l.id === params[0]);
      if (i < 0) return [];
      tabelas[m[1]].splice(i, 1);
      return [{ id: params[0] }];
    }
    if ((m = query.match(/SELECT (.+) FROM "(\w+)" WHERE id_projeto=\$1/)))
      return tabelas[m[2]].filter((l) => l.id_projeto === params[0])
        .map((l) => projetar(l, m[1]));
    if ((m = query.match(/SELECT (.+) FROM "(\w+)" WHERE id=\$1/)))
      return tabelas[m[2]].filter((l) => l.id === params[0])
        .map((l) => projetar(l, m[1]));
    if ((m = query.match(/SELECT (.+) FROM segredos WHERE id_projeto=\$1 AND configurada=true/)))
      return tabelas.segredos.filter((l) => l.id_projeto === params[0] && l.configurada);
    if ((m = query.match(/SELECT (.+) FROM "(\w+)"/)))
      return tabelas[m[2]].map((l) => projetar(l, m[1]));
    throw new Error('sql falso não conhece: ' + query);
  };
}

(async () => {
  const sql = sqlFalso();

  // Deploy: CRUD + validação + conferir + publicar delegado
  const d = await Deploy.metodos.criar(sql, { id_projeto: 1,
    plataforma: 'cloudflare-worker', url: 'https://exemplo.workers.dev',
    versao_publicada: '1.0.0', comando_publicar: 'botão Atualizar a versão' });
  assert.strictEqual(d.plataforma, 'cloudflare-worker');
  await assert.rejects(Deploy.metodos.criar(sql, { id_projeto: 1, url: 'sem-http' }),
    /obrigatório|endereço/);
  await assert.rejects(Deploy.metodos.criar(sql, { id_projeto: 99, plataforma: 'x' }),
    /projeto não encontrado/);
  const conferido = await Deploy.metodos.conferir(sql, d.id, async () => ({
    ok: true, text: async () => JSON.stringify({ versao: '1.1.0', database: 'postgres-neon' }),
  }));
  assert.strictEqual(conferido.status, 'no-ar');
  assert.strictEqual(conferido.versao_publicada, '1.1.0');
  const publicado = await Deploy.metodos.publicar(sql, d.id, async () => ({ versao: '1.1.0' }));
  assert.strictEqual(publicado.publicado, true);
  await assert.rejects(Deploy.metodos.publicar(sql, d.id), /publicarFn/);
  assert.strictEqual((await Deploy.metodos.listar(sql, 1)).length, 1);

  // Espacos: CRUD + conferir repo/pasta injetados
  const e = await Espacos.metodos.criar(sql, { id_projeto: 1,
    repositorio: 'linkportal/Motos03', branch: 'main', space: 'motos03' });
  await assert.rejects(Espacos.metodos.criar(sql, { id_projeto: 1 }), /pelo menos um/);
  const confE = await Espacos.metodos.conferir(sql, e.id, {
    fetchImpl: async () => ({ ok: true, json: async () => ({ private: false, pushed_at: '2026-12-23' }) }),
    fsImpl: { existsSync: () => true },
  });
  assert.strictEqual(confE.repoExiste, true);

  // Conexao: CRUD + testar + listarTabelas (segredo sem contagem)
  const c = await Conexao.metodos.criar(sql, { id_projeto: 1,
    provedor: 'neon-postgres', projeto_neon: 'vfp', banco_dados: 'vfp05', timeout_ms: 10000 });
  assert.strictEqual(c.banco_dados, 'vfp05');
  await assert.rejects(Conexao.metodos.criar(sql,
    { id_projeto: 1, provedor: 'x', timeout_ms: 5 }), /timeout_ms/);
  const teste = await Conexao.metodos.testar(async () => [{ ok: 1 }]);
  assert.strictEqual(teste.ok, true);
  const tabelas = await Conexao.metodos.listarTabelas(async (q) =>
    q.includes('information_schema')
      ? [{ table_name: 'projetos' }, { table_name: 'segredos' }]
      : [{ n: 26 }]);
  assert.deepStrictEqual(tabelas, [
    { tabela: 'projetos', registros: 26 },
    { tabela: 'segredos', registros: null, segredo: true },
  ]);

  // Segredos: estrutura sem valor, valor criptografado, leitura sem valor
  const s1 = await Segredos.metodos.salvar(sql,
    { id_projeto: 1, chave: 'DATABASE_URL', onde_pegar: 'Neon → Connect' }, 'interna-teste');
  assert.strictEqual(s1.configurada, false);
  assert.ok(!('valor_criptografado' in s1) && !('valor' in s1));
  const s2 = await Segredos.metodos.salvar(sql,
    { id_projeto: 1, chave: 'NEON_API_KEY', valor: 'valor-de-teste' }, 'interna-teste');
  assert.strictEqual(s2.configurada, true);
  assert.ok(!JSON.stringify(s2).includes('valor-de-teste'));
  const estados = await Segredos.metodos.listarEstados(sql, 1);
  assert.strictEqual(estados.length, 2);
  assert.ok(!JSON.stringify(estados).includes('valor-de-teste'));
  await assert.rejects(Segredos.metodos.salvar(sql,
    { id_projeto: 1, chave: 'minuscula' }, 'interna-teste'), /DATABASE_URL/);
  let recebidos = null;
  const aplicados = await Segredos.metodos.aplicarNasPlataformas(
    sql, 1, 'interna-teste', async (valores) => { recebidos = valores; });
  assert.deepStrictEqual(aplicados.aplicados, ['NEON_API_KEY']);
  assert.strictEqual(recebidos.NEON_API_KEY, 'valor-de-teste');
  // criptografia ida e volta, e valor guardado não é o texto puro
  const cifrado = await Segredos.criptografar('abc', 'interna-teste');
  assert.ok(!cifrado.includes('abc'));
  assert.strictEqual(await Segredos.descriptografar(cifrado, 'interna-teste'), 'abc');

  // excluir
  assert.strictEqual((await Deploy.metodos.excluir(sql, d.id)).ok, true);
  await assert.rejects(Deploy.metodos.excluir(sql, d.id), /não encontrado/);

  // Objetos trazidos do Motos (1.6.0): métodos puros
  const linhas = [{ id: 1, nome: 'Maria', cidade: 'Curitiba' },
    { id: 2, nome: 'Ana', cidade: 'São Paulo' }];
  assert.deepStrictEqual(
    GridEditavel.metodos.ordenar(linhas, 'nome', 'asc').map((l) => l.id), [2, 1]);
  assert.deepStrictEqual(GridEditavel.metodos.alternarSelecao(['1'], 2), ['1', '2']);
  assert.deepStrictEqual(GridEditavel.metodos.alternarSelecao(['1', '2'], 1), ['2']);
  assert.strictEqual(GridEditavel.metodos.aplicarEdicao(linhas, 1, 'cidade', 'Londrina')[0].cidade, 'Londrina');
  assert.throws(() => GridEditavel.metodos.aplicarEdicao(linhas, 1, 'id', 9), /não é editável/);
  assert.strictEqual(DetalheRegistro.metodos.resumo(
    { nome: 'Kaiross', estado: 'ativo' }, { campoBadge: 'estado' }).badge, 'ativo');
  assert.strictEqual(DetalheRegistro.metodos.grupos(linhas[0], ['id', 'nome', 'cidade'], 2).length, 2);
  assert.strictEqual(Secao.metodos.alternarVisao('grade'), 'indicadores');
  assert.deepStrictEqual(Secao.metodos.mostrar({ empilhado: true }), ['indicadores', 'grade']);
  assert.strictEqual(Secao.metodos.indicadores(linhas).total, 2);
  const csv = ImportarCsv.metodos.parseCsv('nome;cidade\nMaria;Curitiba\nAna;"São; Paulo"');
  assert.strictEqual(csv.separador, ';');
  assert.strictEqual(csv.linhas.length, 2);
  assert.strictEqual(csv.linhas[1].cidade, 'São; Paulo');
  assert.deepStrictEqual(ImportarCsv.metodos.faltando(csv.cabecalho, ['nome', 'email']), ['email']);
  assert.ok(ImportarCsv.metodos.modeloCsv(['nome', 'cidade']).startsWith('nome;cidade'));
  assert.strictEqual(ImportarCsv.metodos.numeroBr('R$ 1.234,56'), 1234.56);
  assert.strictEqual(CartaoProduto.metodos.percentualDesconto(75, 100), 25);
  assert.strictEqual(CartaoProduto.metodos.percentualDesconto(100, 90), 0);
  const cartao = CartaoProduto.metodos.dados(
    { id: 7, nome: 'Moto X', preco: 100, preco_antigo: 200, categoria: 'motos' });
  assert.strictEqual(cartao.desconto, 50);
  assert.ok(cartao.precoFormatado.includes('100'));

  console.log('TODOS OS TESTES DE OBJETOS PASSARAM');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
