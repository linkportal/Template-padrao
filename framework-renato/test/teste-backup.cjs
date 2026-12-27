// Testes do backup padrão (api/backup.cjs) com SQL falso em memória:
// exporta todas as tabelas de dados menos configurar/segredos/sessoes
// e colunas de credencial; restaura por id (upsert) sem apagar;
// diagnose só contagens; aviso de 7 dias.
'use strict';
const assert = require('assert');
const { criarBackup, estadoVencimento, ordenarTabelas, limparValor } =
  require('../api/backup.cjs');

let testes = 0;
const ok = (nome, cond) => { testes++; assert(cond, nome); console.log('ok -', nome); };

// lógica pura
ok('vencido sem backup', estadoVencimento(null).vencido === true);
ok('vencido com 7 dias', estadoVencimento(
  new Date(Date.now() - 7 * 86400000).toISOString()).vencido === true);
ok('em dia com 6 dias', estadoVencimento(
  new Date(Date.now() - 6 * 86400000).toISOString()).vencido === false);
ok('pais antes dos filhos', (() => {
  const ordem = ordenarTabelas(['filho', 'pai', 'solto'], { filho: ['pai'] });
  return ordem.indexOf('pai') < ordem.indexOf('filho');
})());
ok('limparValor tira credencial de JSONB', (() => {
  const v = limparValor({ nome: 'x', token: 'segredo',
    dados: { senha_hash: 'h', ok: 1 } });
  return v.nome === 'x' && !('token' in v) && v.dados.ok === 1 &&
    !('senha_hash' in v.dados);
})());

// banco falso: catálogo + union de export/diagnose + inserts capturados
function bancoFalso() {
  const colunas = [
    // tabela, coluna, tipo, identidade, geração, anulável, padrão
    ['configurar', 'chave', 'text', 'NO', null, 'NO', null],
    ['configurar', 'valor', 'text', 'NO', null, 'YES', null],
    ['sessoes', 'id', 'bigint', 'YES', 'ALWAYS', 'NO', null],
    ['sessoes', 'token_hash', 'text', 'NO', null, 'NO', null],
    ['usuarios', 'id', 'bigint', 'YES', 'ALWAYS', 'NO', null],
    ['usuarios', 'nome', 'text', 'NO', null, 'NO', null],
    ['usuarios', 'email', 'text', 'NO', null, 'NO', null],
    ['usuarios', 'senha_hash', 'text', 'NO', null, 'NO', null],
    ['lojas', 'id', 'bigint', 'YES', 'ALWAYS', 'NO', null],
    ['lojas', 'nome', 'text', 'NO', null, 'NO', null],
    ['produtos', 'id', 'bigint', 'YES', 'ALWAYS', 'NO', null],
    ['produtos', 'loja_id', 'bigint', 'NO', null, 'YES', null],
    ['produtos', 'nome', 'text', 'NO', null, 'NO', null],
    ['produtos', 'dados', 'jsonb', 'NO', null, 'NO', "'{}'::jsonb"],
    ['preferencias', 'chave', 'text', 'NO', null, 'NO', null],
    ['preferencias', 'valor', 'jsonb', 'NO', null, 'NO', "'{}'::jsonb"],
    ['preferencias', 'atualizado_em', 'timestamp with time zone',
      'NO', null, 'YES', 'now()'],
  ].map((c, i) => ({ table_name: c[0], column_name: c[1],
    data_type: c[2], is_identity: c[3], identity_generation: c[4],
    is_nullable: c[5], column_default: c[6], ordinal_position: i }));
  const dados = {
    lojas: [{ id: 1, nome: 'Motos03' }],
    produtos: [{ id: 10, loja_id: 1, nome: 'Volt',
      dados: { token: 'nao-vai', cor: 'azul' } }],
    usuarios: [{ id: 1, nome: 'Renato', email: 'r@exemplo.invalid' }],
    preferencias: [],
  };
  const estado = { inserts: [], marca: null, setval: [] };
  async function sql(env, query, params) {
    const q = query.replace(/\s+/g, ' ').trim().toLowerCase();
    if (q.includes('information_schema.columns')) return colunas;
    if (q.includes('primary key'))
      return [['configurar', 'chave'], ['sessoes', 'id'], ['usuarios', 'id'],
        ['lojas', 'id'], ['produtos', 'id'], ['preferencias', 'chave']]
        .map(([t, c]) => ({ table_name: t, column_name: c, ordinal_position: 1 }));
    if (q.includes('referential_constraints'))
      return [{ tabela: 'produtos', referencia: 'lojas' }];
    if (q.startsWith('select valor from preferencias'))
      return estado.marca ? [{ valor: estado.marca }] : [];
    if (q.startsWith('insert into preferencias')) {
      estado.marca = JSON.parse(params[1]); return [];
    }
    if (q.includes('union all') && q.includes('json_agg')) {
      // export: devolve linhas das tabelas pedidas na consulta
      return Object.keys(dados)
        .filter((t) => q.includes("'" + t + "' as tabela"))
        .map((t) => ({ tabela: t, linhas: dados[t] }));
    }
    if (q.includes('union all') && q.includes('count(*)')) {
      return Object.keys(dados)
        .filter((t) => q.includes("'" + t + "' as tabela"))
        .map((t) => ({ tabela: t, n: dados[t].length }));
    }
    if (q.startsWith('insert into ')) {
      estado.inserts.push({ q, params });
      if (q.includes('insert into produtos') &&
          JSON.parse(params[0]).length > 1)
        throw new Error('unique violation simulada');
      return [];
    }
    if (q.includes('setval')) { estado.setval.push(q); return []; }
    throw new Error('SQL falso não conhece: ' + q.slice(0, 100));
  }
  return { sql, estado };
}

async function principal() {
  const { sql, estado } = bancoFalso();
  const auditado = [];
  const backup = criarBackup({ sql, servico: 'teste', versao: '1.0.0',
    caminhoBase: '/api/teste/backup',
    exigirAdmin: (req) => {
      if (req.headers.get('x-admin-token') !== 'token-teste')
        throw Object.assign(new Error('Token Admin ausente ou inválido'),
          { status: 401 });
    },
    auditar: async (env, acao) => { auditado.push(acao); },
    codigo: { repo: 'linkportal/Teste', branch: 'main' } });
  const env = {};
  const chamar = (metodo, caminho, corpo, cab) => backup.tratar(
    new Request('http://localhost' + caminho, { method: metodo,
      headers: Object.assign({ 'Content-Type': 'application/json' }, cab || {}),
      body: corpo === undefined ? undefined : JSON.stringify(corpo) }), env);
  const admin = { 'X-Admin-Token': 'token-teste' };

  let r = await chamar('GET', '/api/teste/backup/diagnose');
  ok('diagnose sem token 401', r.status === 401);
  r = await chamar('GET', '/api/outra-coisa', undefined, admin);
  ok('rota fora do backup devolve null', r === null);

  r = await chamar('GET', '/api/teste/backup/estado', undefined, admin);
  const est = await r.json();
  ok('estado inicial vencido (nunca fez)', est.vencido === true &&
    est.ultimo_backup === null);
  ok('estado traz zip do código GitHub',
    est.codigo.zip_url ===
      'https://github.com/linkportal/Teste/archive/refs/heads/main.zip');
  ok('configurar/sessoes fora do backup',
    est.fora_do_backup.includes('configurar') &&
    est.fora_do_backup.includes('sessoes'));

  r = await chamar('GET', '/api/teste/backup/diagnose', undefined, admin);
  const diag = await r.json();
  ok('diagnose contagens sem dados pessoais',
    diag.contagens.lojas === 1 && diag.contagens.produtos === 1 &&
    diag.total_registros === 3 && !JSON.stringify(diag).includes('Volt'));

  r = await chamar('GET', '/api/teste/backup/export', undefined, admin);
  const exp = await r.json();
  ok('export todas as tabelas de dados',
    ['lojas', 'produtos', 'usuarios', 'preferencias']
      .every((t) => Array.isArray(exp.tabelas[t])));
  ok('export sem configurar/sessoes',
    !exp.tabelas.configurar && !exp.tabelas.sessoes);
  ok('export sem senha_hash nem token em JSONB',
    !JSON.stringify(exp).includes('senha_hash') &&
    !JSON.stringify(exp).includes('nao-vai') &&
    exp.tabelas.produtos[0].dados.cor === 'azul');
  ok('export registrou último backup + auditoria',
    Boolean(estado.marca && estado.marca.at) &&
    auditado.includes('backup.gerar'));

  r = await chamar('GET', '/api/teste/backup/estado', undefined, admin);
  ok('estado em dia depois do export', (await r.json()).vencido === false);

  // restaurar: arquivo com lojas/produtos/usuarios + tabela proibida
  estado.inserts.length = 0;
  r = await chamar('POST', '/api/teste/backup/import', { payload: {
    app: 'teste-backup', tabelas: {
      configurar: [{ chave: 'ADMIN_TOKEN', valor: 'nao-entra' }],
      lojas: [{ id: 1, nome: 'Motos03 atualizada' }],
      produtos: [{ id: 10, loja_id: 1, nome: 'Volt', dados: { cor: 'azul' } },
        { id: 11, loja_id: 1, nome: 'Nova', dados: {} }],
      usuarios: [{ id: 1, nome: 'Renato', email: 'r@exemplo.invalid' }],
    } } }, admin);
  const imp = await r.json();
  ok('import ignora configurar', imp.ignoradas.includes('configurar') &&
    !estado.inserts.some((i) => i.q.includes('insert into configurar')));
  ok('import upsert por id sem apagar',
    estado.inserts.some((i) => i.q.includes('insert into lojas') &&
      i.q.includes('on conflict (id) do update')) &&
    !estado.inserts.some((i) => i.q.startsWith('delete')));
  ok('import identidade sempre usa overriding',
    estado.inserts.some((i) => i.q.includes('overriding system value')));
  ok('import lote que falhou tentou linha a linha',
    imp.resultados.produtos.restaurados === 2);
  ok('import usuario sem senha entra com marcador, sem tocar credencial',
    estado.inserts.some((i) => i.q.includes('insert into usuarios') &&
      i.params[0].includes('restaurado-sem-credencial') &&
      !i.q.includes('senha_hash = excluded')));
  ok('import ajusta sequência de id', estado.setval.length >= 2);
  ok('import auditado', auditado.includes('backup.restaurar'));

  r = await chamar('POST', '/api/teste/backup/import',
    { qualquer: 'coisa' }, admin);
  ok('import arquivo inválido 400', r.status === 400);

  // formato Motos03 ({tables}) e formato antigo (tabelas na raiz)
  r = await chamar('POST', '/api/teste/backup/import',
    { tables: { lojas: [{ id: 2, nome: 'Outra' }] } }, admin);
  ok('import aceita formato tables (Motos03)',
    (await r.json()).resultados.lojas.restaurados === 1);
  r = await chamar('POST', '/api/teste/backup/import',
    { lojas: [{ id: 3, nome: 'Antiga' }] }, admin);
  ok('import aceita backup antigo na raiz',
    (await r.json()).resultados.lojas.restaurados === 1);

  console.log('\n' + testes + '/' + testes + ' testes backup framework');
}
principal().catch((e) => { console.error(e); process.exit(1); });
