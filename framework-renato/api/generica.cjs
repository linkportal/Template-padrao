// API genérica reutilizável — núcleo comum de todos os projetos.
// Um lugar só: health, versão, dados, configurar A–F e OBJETOS com
// métodos próprios (padrão Visual FoxPro/dBASE do Renato: cada objeto
// tem seus métodos e chama a API por eles, sem rota solta por tela).
// Mesmo código no Node local e no Cloudflare Worker, sem dependências;
// banco Neon Postgres via endpoint SQL HTTP (api/neon.cjs).
//
// Uso:
//   const { criarApiGenerica } = require('./generica.cjs');
//   const api = criarApiGenerica({
//     servico: 'logzz02', versao: '0.2.0',
//     tabelas: ['produtos','vendas'], publicas: ['produtos'],
//     objetos: {
//       Produtos: {
//         listar: { publico: true, descricao: 'Produtos ativos',
//           executar: async ({ sql, args }) =>
//             sql('select * from produtos where ativo limit $1',
//                 [Number(args.limite) || 100]) },
//       },
//       Vendas: {
//         resumo: async ({ sql }) =>   // função solta = só Admin
//           (await sql('select count(*)::int as total from vendas', []))[0],
//       },
//     },
//   });
//   // local: servidor.cjs (criarServidor) | nuvem: montarWorker()
//
// Rotas:
//   GET  /api/health                 -> { ok, servico, versao, database }
//   GET  /api/versao                 -> { servico, versao }
//   GET|POST /api/dados/:tabela      -> leitura pública só de `publicas`;
//                                       escrita só com token Admin
//   GET  /api/configurar             -> só estado A–F, sem valor (abre
//                                       sem token; ver configurar.cjs)
//   POST /api/configurar[/aplicar]   -> salvar/aplicar: token Admin
//   GET  /api/objetos                -> registro: objetos e métodos
//   GET  /api/modo                  -> { producao, desenvolvimento,
//                                       acessoDireto } (público)
//   POST /api/acesso-direto         -> passe sem senha, só em
//                                       desenvolvimento (acesso.cjs)
//   POST /api/modo {producao}       -> interruptor, só token Admin
//   GET|POST /api/objeto/:nome/:metodo
//        -> chama o método do objeto; corpo JSON (ou query no GET) são
//           os argumentos; método `publico:true` abre, o resto exige
//           token Admin. Resposta: { ok:true, objeto, metodo, resultado }
//           (método pode devolver Response pronta, que passa direto).
//
// Contexto do método: { env, req, args, admin, sql(query, params) }.
// Segredos só do ambiente/secret: DATABASE_URL e ADMIN_TOKEN. Nunca no
// código, nunca no chat, nunca devolvidos numa resposta.
'use strict';

function dependenciasPadrao() {
  // No Worker os módulos vêm embutidos e são passados em `deps`;
  // no Node local o require resolve os irmãos desta pasta.
  if (typeof require !== 'function') return {};
  try { return {
    criarApi: require('./nucleo.cjs').criarApi,
    criarConfigurar: require('./configurar.cjs').criarConfigurar,
    lojaSql: require('./configurar.cjs').lojaSql,
    sqlNeon: require('./neon.cjs').sqlNeon,
    criarAcesso: require('./acesso.cjs').criarAcesso,
  }; } catch { return {}; } // Worker embutido: deps vêm de fora
}

function criarApiGenerica(config, deps) {
  const d = Object.assign({}, dependenciasPadrao(), deps || {});
  if (!d.criarApi || !d.criarConfigurar || !d.lojaSql || !d.sqlNeon)
    throw new Error('api/generica.cjs: dependências do framework não ' +
      'carregadas (nucleo/configurar/neon) — no Worker passe deps');
  const sql = config.sqlImpl || d.sqlNeon;
  const loja = config.lojaConfigurar || d.lojaSql(sql);
  const configurar = d.criarConfigurar({
    loja,
    workerNome: config.workerNome || config.servico,
    catalogo: config.catalogo,
    fetchImpl: config.fetchImpl,
  });
  // Acesso direto de desenvolvimento + interruptor de produção
  // (padrão 27/12/2026, api/acesso.cjs). Sem criarAcesso nas deps
  // (Worker antigo), a API segue só com token, sem quebrar.
  const acesso = d.criarAcesso
    ? d.criarAcesso({ loja, configurar }) : null;
  const nucleo = d.criarApi(Object.assign({}, config,
    { sqlImpl: sql, acesso }));

  // Registro de objetos: nome -> { metodo -> função | {publico, executar} }
  const NOMES = /^[A-Za-z][A-Za-z0-9_]*$/;
  const objetos = new Map();
  for (const [nome, metodos] of Object.entries(config.objetos || {})) {
    if (!NOMES.test(nome)) throw new Error('Nome de objeto inválido: ' + nome);
    const mapa = new Map();
    for (const [metodo, def] of Object.entries(metodos || {})) {
      if (!NOMES.test(metodo))
        throw new Error('Nome de método inválido: ' + nome + '.' + metodo);
      const normal = typeof def === 'function'
        ? { publico: false, descricao: '', executar: def } : def;
      if (!normal || typeof normal.executar !== 'function')
        throw new Error('Método sem executar: ' + nome + '.' + metodo);
      mapa.set(metodo, { publico: Boolean(normal.publico),
        descricao: normal.descricao || '', executar: normal.executar });
    }
    objetos.set(nome, mapa);
  }

  function json(status, corpo) {
    return new Response(JSON.stringify(corpo), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token, X-Acesso-Desenvolvimento',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS' },
    });
  }
  const erro = (status, msg) => Object.assign(new Error(msg), { status });

  function registro() {
    return [...objetos.entries()].map(([nome, metodos]) => ({
      nome,
      metodos: [...metodos.entries()].map(([metodo, def]) => ({
        nome: metodo, publico: def.publico, descricao: def.descricao,
        rota: '/api/objeto/' + nome + '/' + metodo,
      })),
    }));
  }

  async function chamarObjeto(req, env, nome, metodo) {
    const metodos = objetos.get(nome);
    if (!metodos) throw erro(404, 'Objeto não encontrado: ' + nome +
      '. Objetos: ' + ([...objetos.keys()].join(', ') || '(nenhum)'));
    const def = metodos.get(metodo);
    if (!def) throw erro(404, 'Método não encontrado: ' + nome + '.' + metodo +
      '. Métodos: ' + [...metodos.keys()].join(', '));
    // Método público sem nenhuma credencial não precisa consultar a
    // configurar no banco: admin é falso e a resposta não depende do
    // estado do acesso (evita travar método público se o banco cair).
    const temCredencial = Boolean(
      req.headers.get('x-admin-token') ||
      req.headers.get('authorization') ||
      req.headers.get('x-acesso-desenvolvimento') ||
      /(?:^|;\s*)acesso_desenvolvimento=/.test(
        req.headers.get('cookie') || ''));
    const acessoCfg = def.publico && !temCredencial
      ? { modo: 'estado', tokenExiste: true, tokenValido: false }
      : await configurar.estadoAcesso(req, env)
        .catch(() => ({ modo: 'estado', tokenExiste: true,
          tokenValido: false }));
    const desenvolvimento = !acessoCfg.tokenValido && acesso &&
        temCredencial
      ? await acesso.ehDesenvolvimento(req, env).catch(() => false)
      : false;
    const admin = acessoCfg.tokenValido || desenvolvimento;
    if (!def.publico && !admin) {
      if (!acessoCfg.tokenExiste)
        throw erro(503, nome + '.' + metodo + ' exige token Admin, mas ' +
          'nenhum ADMIN_TOKEN foi configurado ainda (letra A)');
      throw erro(401, 'Token Admin ausente ou inválido para ' +
        nome + '.' + metodo);
    }
    let args = {};
    if (req.method === 'GET') {
      args = Object.fromEntries(new URL(req.url).searchParams.entries());
    } else {
      const corpo = await req.json().catch(() => ({}));
      args = (corpo && typeof corpo === 'object' && !Array.isArray(corpo))
        ? (corpo.args && typeof corpo.args === 'object' ? corpo.args : corpo)
        : {};
    }
    const resultado = await def.executar({
      env, req, args, admin, desenvolvimento,
      sql: (query, params) => sql(env, query, params || []),
    });
    if (resultado instanceof Response) return resultado;
    return json(200, { ok: true, objeto: nome, metodo,
      resultado: resultado === undefined ? null : resultado });
  }

  async function tratar(req, env) {
    const caminho = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
    try {
      if (req.method === 'OPTIONS' && caminho.startsWith('/api/'))
        return json(204, {});
      if (acesso) {
        const rModo = await acesso.tratar(req, env);
        if (rModo) return rModo;
      }
      const rCfg = await configurar.tratar(req, env);
      if (rCfg) return rCfg;
      if (caminho === '/api/objetos' && req.method === 'GET')
        return json(200, { servico: config.servico || 'api',
          versao: config.versao || '0.1.0', objetos: registro() });
      const m = caminho.match(
        /^\/api\/objeto\/([A-Za-z][A-Za-z0-9_]*)\/([A-Za-z][A-Za-z0-9_]*)$/);
      if (m) {
        if (!['GET', 'POST'].includes(req.method))
          return json(405, { erro: 'Use GET ou POST em /api/objeto/:nome/:metodo' });
        return await chamarObjeto(req, env, m[1], m[2]);
      }
      if (caminho.startsWith('/api/objeto'))
        return json(404, { erro: 'Rota de objeto inválida: ' + caminho +
          ' — use /api/objeto/:nome/:metodo (registro em /api/objetos)' });
      return nucleo.tratar(req, env); // health, versão, dados, invoke
    } catch (e) {
      return json(e.status || 500, { erro: e.message || 'Erro interno' });
    }
  }

  return { tratar, registro, configurar, nucleo, acesso };
}

// Site + API no mesmo endereço (padrão nomeNN, sem Worker -api separado):
// páginas embutidas por rota, /api/* na API genérica e, opcionalmente,
// páginas não embutidas buscadas numa base de reserva (GitHub Pages).
// config.paginas: { index:'<html>', admin:'<html>', vendas:'<html>' }
// config.rotas:   { '/': 'index', '/vendas': 'vendas', ... }
// config.paginaReservaBase: 'https://...github.io/projeto' (opcional)
function criarManipuladorSite(config, deps) {
  const api = criarApiGenerica(config, deps);
  const paginas = config.paginas || {};
  const rotas = config.rotas || {};
  return async function tratar(req, env) {
    const caminho = new URL(req.url).pathname;
    if (caminho.startsWith('/api/')) return api.tratar(req, env);
    const chave = rotas[caminho] ||
      (caminho.startsWith('/admin') ? 'admin' : null) ||
      (caminho === '/' || caminho === '/index.html' ? 'index' : null);
    const html = chave ? paginas[chave] : null;
    if (html && (req.method === 'GET' || req.method === 'HEAD'))
      return new Response(req.method === 'HEAD' ? null : html, {
        headers: { 'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache' } });
    if (config.paginaReservaBase && req.method === 'GET' &&
        /\.(html|css|js|png|jpg|jpeg|svg|ico)$/.test(caminho)) {
      const r = await fetch(config.paginaReservaBase + caminho)
        .catch(() => null);
      if (r && r.ok) return new Response(r.body, { status: 200, headers: {
        'Content-Type': r.headers.get('Content-Type') ||
          'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
    }
    return new Response('Não encontrado: ' + caminho + '\n' +
      (config.servico || 'site') + (config.urlSite ? ': ' + config.urlSite : ''),
      { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  };
}

if (typeof module !== 'undefined' && module.exports)
  module.exports = { criarApiGenerica, criarManipuladorSite };
