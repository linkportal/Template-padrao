// Núcleo de API comum a todos os projetos — sem dependências.
// Mesmo código no Node local e no Cloudflare Worker; banco Neon Postgres
// via endpoint SQL HTTP (api/neon.cjs). Segredos só do ambiente/secret:
// DATABASE_URL e ADMIN_TOKEN. Nunca no código, nunca no chat.
//
// Uso:
//   const { criarApi } = require('./nucleo.cjs');
//   const api = criarApi({ servico: 'meu-projeto-api', versao: '0.1.0',
//     tabelas: ['produtos','categorias','settings'],
//     publicas: ['produtos','categorias','settings'] });
//   // local: servidor.cjs  |  nuvem: montarWorker() em servidor.cjs
//
// Regras fixas do padrão Renato:
// - leitura pública só das tabelas em `publicas`; resto exige token Admin
// - escrita só com token Admin; sem ADMIN_TOKEN no servidor, escrita desligada
// - tabelas de chaves (configurar/configuracoes) bloqueadas com 403
// - campos desconhecidos caem em `dados` JSONB, quando a coluna existe
// - settings público nunca devolve chave com cara de segredo
'use strict';

function criarApi(config) {
  const VERSAO = config.versao || '0.1.0';
  const SERVICO = config.servico || 'api';
  const TABELAS = new Set(config.tabelas || []);
  const PUBLICAS = new Set(config.publicas || []);
  const BLOQUEADAS = new Set(config.bloqueadas || ['configurar', 'configuracoes']);

  const IDENT = /^[a-z_][a-z0-9_]*$/;
  const cacheColunas = new Map();

  function json(status, corpo) {
    return new Response(JSON.stringify(corpo), {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token, X-Acesso-Desenvolvimento',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      },
    });
  }


  async function colunas(env, tabela) {
    if (cacheColunas.has(tabela)) return cacheColunas.get(tabela);
    const rows = await sql(env,
      'select column_name from information_schema.columns where table_schema = $1 and table_name = $2',
      ['public', tabela]);
    const cols = new Set(rows.map((r) => r.column_name));
    if (cols.size) cacheColunas.set(tabela, cols);
    return cols;
  }

  function ehAdmin(req, env) {
    if (!env.ADMIN_TOKEN) return false;
    const cab = req.headers.get('x-admin-token') ||
      (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    return cab !== '' && cab === env.ADMIN_TOKEN;
  }

  // Acesso direto de desenvolvimento (api/acesso.cjs): em modo
  // desenvolvimento o passe vale como Admin para dados; em produção
  // não vale nada. Salvar chave/aplicar/interruptor nunca aceitam o
  // passe — isso é do configurar.cjs/acesso.cjs, que só olham token.
  async function ehDesenvolvimento(req, env) {
    return config.acesso
      ? config.acesso.ehDesenvolvimento(req, env).catch(() => false)
      : false;
  }

  function exigirAdmin(req, env) {
    if (!env.ADMIN_TOKEN) throw Object.assign(new Error('ADMIN_TOKEN não configurado no servidor; escrita desligada'), { status: 503 });
    if (!ehAdmin(req, env)) throw Object.assign(new Error('Token Admin ausente ou inválido'), { status: 401 });
  }

  function validarTabela(tabela) {
    if (BLOQUEADAS.has(tabela)) throw Object.assign(new Error('Tabela bloqueada'), { status: 403 });
    if (!TABELAS.has(tabela)) throw Object.assign(new Error('Tabela não encontrada: ' + tabela), { status: 404 });
  }

  function validarColuna(cols, col) {
    if (!IDENT.test(col) || !cols.has(col)) {
      throw Object.assign(new Error('Coluna inválida: ' + col), { status: 400 });
    }
  }

  // Separa campos conhecidos (colunas) dos dinâmicos (vão para `dados` JSONB).
  function separar(cols, dados) {
    const conhecidos = {};
    const extras = {};
    for (const [k, v] of Object.entries(dados || {})) {
      if (k === 'dados' && v && typeof v === 'object') Object.assign(extras, v);
      else if (cols.has(k))
        // Coluna jsonb (ex.: canal_ids) recebe objeto/lista como JSON;
        // sem isto o Neon devolve "invalid input syntax for type json".
        conhecidos[k] = v !== null && typeof v === 'object'
          ? JSON.stringify(v) : v;
      else extras[k] = v;
    }
    if (Object.keys(extras).length && cols.has('dados')) conhecidos.dados = JSON.stringify(extras);
    return conhecidos;
  }

  async function consultar(env, tabela, op) {
    const cols = await colunas(env, tabela);
    if (!cols.size) throw Object.assign(new Error('Tabela sem colunas no banco: ' + tabela), { status: 502 });
    let selecao = '*';
    if (op.columns && op.columns !== '*') {
      const lista = String(op.columns).split(',').map((c) => c.trim()).filter(Boolean);
      lista.forEach((c) => validarColuna(cols, c));
      selecao = lista.join(', ');
    }
    const onde = [];
    const params = [];
    const add = (trecho, valor) => { params.push(valor); onde.push(trecho.replace('?', '$' + params.length)); };
    for (const [col, val] of Object.entries(op.eq || {})) {
      validarColuna(cols, col);
      if (val === null) onde.push(col + ' is null');
      else add(col + ' = ?', val);
    }
    if (op.ilike) {
      validarColuna(cols, op.ilike.column);
      add(op.ilike.column + ' ilike ?', op.ilike.value);
    }
    if (op.in && Array.isArray(op.in.values) && op.in.values.length) {
      validarColuna(cols, op.in.column);
      const marcas = op.in.values.map((v) => { params.push(v); return '$' + params.length; });
      onde.push(op.in.column + ' in (' + marcas.join(', ') + ')');
    }
    // settings público nunca vaza chave com cara de segredo.
    if (tabela === 'settings' && !op.admin) {
      onde.push("key !~* '(secret|token|senha|password|api[_-]?key|chave)'");
    }
    let query = 'select ' + selecao + ' from ' + tabela;
    if (onde.length) query += ' where ' + onde.join(' and ');
    if (op.order) {
      validarColuna(cols, op.order);
      query += ' order by ' + op.order + (op.ascending === false ? ' desc' : ' asc');
    }
    const limite = Math.min(Math.max(parseInt(op.limit, 10) || 1000, 1), 5000);
    query += ' limit ' + limite;
    return sql(env, query, params);
  }

  async function inserir(env, tabela, dados) {
    const cols = await colunas(env, tabela);
    const linhas = Array.isArray(dados) ? dados : [dados];
    const saida = [];
    for (const linha of linhas) {
      const campos = separar(cols, linha);
      const nomes = Object.keys(campos);
      if (!nomes.length) throw Object.assign(new Error('Nada para inserir'), { status: 400 });
      const marcas = nomes.map((_, i) => '$' + (i + 1));
      const rows = await sql(env,
        'insert into ' + tabela + ' (' + nomes.join(', ') + ') values (' + marcas.join(', ') + ') returning *',
        nomes.map((n) => campos[n]));
      saida.push(rows[0]);
    }
    return saida;
  }

  async function atualizar(env, tabela, dados, match) {
    const cols = await colunas(env, tabela);
    const campos = separar(cols, dados);
    const nomes = Object.keys(campos);
    const chaves = Object.keys(match || {});
    if (!nomes.length) throw Object.assign(new Error('Nada para atualizar'), { status: 400 });
    if (!chaves.length) throw Object.assign(new Error('Atualização sem filtro é proibida'), { status: 400 });
    chaves.forEach((c) => validarColuna(cols, c));
    const params = nomes.map((n) => campos[n]);
    const sets = nomes.map((n, i) => n + ' = $' + (i + 1));
    if (cols.has('updated_at') && !nomes.includes('updated_at')) sets.push('updated_at = now()');
    const onde = chaves.map((c) => { params.push(match[c]); return c + ' = $' + params.length; });
    return sql(env,
      'update ' + tabela + ' set ' + sets.join(', ') + ' where ' + onde.join(' and ') + ' returning *',
      params);
  }

  async function excluir(env, tabela, match) {
    const cols = await colunas(env, tabela);
    const chaves = Object.keys(match || {});
    if (!chaves.length) throw Object.assign(new Error('Exclusão sem filtro é proibida'), { status: 400 });
    chaves.forEach((c) => validarColuna(cols, c));
    const params = [];
    const onde = chaves.map((c) => { params.push(match[c]); return c + ' = $' + params.length; });
    return sql(env, 'delete from ' + tabela + ' where ' + onde.join(' and ') + ' returning *', params);
  }

  async function tratar(req, env) {
    const url = new URL(req.url);
    const caminho = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (req.method === 'OPTIONS') return json(204, {});
      if (caminho === '/api/versao') return json(200, { versao: VERSAO, servico: SERVICO });
      if (caminho === '/api/health') {
        let banco = 'sem DATABASE_URL';
        if (env.DATABASE_URL) {
          try { await sql(env, 'select 1 as ok', []); banco = 'neon conectado'; }
          catch (e) { banco = 'erro: ' + e.message; }
        }
        return json(200, { ok: true, servico: SERVICO, versao: VERSAO, database: banco, escrita: env.ADMIN_TOKEN ? 'com token Admin' : 'desligada (sem ADMIN_TOKEN)' });
      }

      const mDados = caminho.match(/^\/api\/dados\/([a-z_][a-z0-9_]*)$/);
      const mInvoke = caminho.match(/^\/api\/invoke\/([a-z0-9-]+)$/);

      if (mInvoke) {
        // Edge Functions do Supabase viram rotas aqui uma a uma (ver MIGRACAO-NEON.md).
        return json(501, { erro: 'Função ainda não migrada para a API Neon: ' + mInvoke[1] });
      }
      if (!mDados) return json(404, { erro: 'Rota não encontrada: ' + caminho });

      const tabela = mDados[1];
      validarTabela(tabela);
      const corpo = req.method === 'GET' ? {} : await req.json().catch(() => ({}));

      if (req.method === 'GET' || corpo.acao === 'select') {
        const admin = ehAdmin(req, env) || await ehDesenvolvimento(req, env);
        if (!PUBLICAS.has(tabela) && !admin) {
          throw Object.assign(new Error('Leitura desta tabela exige token Admin'), { status: 401 });
        }
        const op = Object.assign({}, corpo, { admin });
        if (req.method === 'GET') {
          op.eq = {};
          for (const [k, v] of url.searchParams.entries()) {
            if (k === 'ordem') op.order = v;
            else if (k === 'limite') op.limit = v;
            else if (k === 'colunas') op.columns = v;
            else op.eq[k] = v;
          }
        }
        const rows = await consultar(env, tabela, op);
        return json(200, corpo.maybeSingle ? (rows[0] || null) : rows);
      }

      if (!ehAdmin(req, env) && !(await ehDesenvolvimento(req, env)))
        exigirAdmin(req, env); // lança 401/503 com a mensagem padrão
      if (corpo.acao === 'insert') return json(200, await inserir(env, tabela, corpo.dados));
      if (corpo.acao === 'update') return json(200, await atualizar(env, tabela, corpo.dados, corpo.match));
      if (corpo.acao === 'delete') return json(200, await excluir(env, tabela, corpo.match));
      return json(400, { erro: 'Ação inválida. Use select, insert, update ou delete.' });
    } catch (e) {
      return json(e.status || 500, { erro: e.message || 'Erro interno' });
    }
  }

  async function sql(env, query, params) {
    if (config.sqlImpl) return config.sqlImpl(env, query, params);
    if (!env.DATABASE_URL) throw Object.assign(new Error('DATABASE_URL não configurada no servidor'), { status: 503 });
    const u = new URL(env.DATABASE_URL);
    const r = await fetch('https://' + u.host + '/sql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': env.DATABASE_URL },
      body: JSON.stringify({ query, params: params || [] }),
    });
    const texto = await r.text();
    let dados = null;
    try { dados = JSON.parse(texto); } catch { /* não-JSON */ }
    if (!r.ok) {
      const msg = (dados && (dados.message || dados.error)) || ('Neon HTTP ' + r.status);
      throw Object.assign(new Error(msg), { status: 502 });
    }
    return (dados && dados.rows) || [];
  }

  return { tratar, VERSAO, TABELAS, PUBLICAS };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { criarApi };
