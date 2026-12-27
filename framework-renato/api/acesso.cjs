// Acesso direto de desenvolvimento + interruptor de produção —
// padrão Renato (27/12/2026), igual em todos os projetos:
//
// 1) Durante o desenvolvimento existe sempre um botão "Acesso direto
//    (desenvolvimento)": entra sem senha e trabalha como Admin.
// 2) Na parte Admin fica o interruptor "Desenvolvimento acabou /
//    produção". O Renato liga quando for vender/produção: o acesso
//    direto some na hora (sessões de desenvolvimento param de valer)
//    e a senha/token passa a ser exigida.
// 3) O interruptor só muda com Admin de verdade (token Admin letra A
//    ou login de administrador com senha) — sessão de desenvolvimento
//    NÃO liga nem desliga, para ninguém travar o Renato fora nem
//    reabrir um projeto já em produção. Reversível só pelo Admin.
// 4) Segredo nunca enfraquece: salvar chave A–F, "Aplicar nas
//    plataformas", redefinir senha e gerenciar usuários continuam
//    exigindo token/senha real mesmo em desenvolvimento (quem chama
//    bloqueia essas rotas para a sessão de desenvolvimento), e valor
//    de chave nunca aparece na tela.
//
// Estado persistido na tabela `configurar` do projeto, chave
// MODO_PRODUCAO ('1' = produção, ausente/'0' = desenvolvimento,
// o padrão inicial). Não é segredo e não entra no catálogo A–F;
// nenhuma resposta devolve valor de chave.
//
// A sessão de desenvolvimento é um passe assinado (HMAC-SHA256 com
// material do servidor: ADMIN_TOKEN ou DATABASE_URL, que nunca saem
// daqui), válido por 12h, conferido a cada uso junto com o modo:
// ligou produção, o passe morre na hora. Vai no cabeçalho
// X-Acesso-Desenvolvimento ou no cookie acesso_desenvolvimento.
//
// Rotas (criarAcesso(...).tratar):
//   GET  /api/modo           -> { producao, desenvolvimento,
//                                 acessoDireto } (público, sem segredo)
//   POST /api/acesso-direto  -> só em desenvolvimento; devolve
//                               { ok, acesso, expiraEm } + cookie
//   POST /api/modo           -> { producao: true|false }, só Admin
//                               real (token ou autenticadoReal())
'use strict';

const CHAVE_MODO = 'MODO_PRODUCAO';
const CABECALHO = 'x-acesso-desenvolvimento';
const COOKIE = 'acesso_desenvolvimento';
const VALIDADE_MS = 12 * 60 * 60 * 1000;

function json(status, corpo, extra) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers':
        'Content-Type, Authorization, X-Admin-Token, X-Acesso-Desenvolvimento, X-Requested-With',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    }, extra || {}),
  });
}
const erro = (status, msg) => Object.assign(new Error(msg), { status });

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (s) => Uint8Array.from(
  atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

function criarAcesso(opcoes) {
  const loja = opcoes.loja; // { listar(env)->Map, salvar(env,nome,valor) }
  const configurar = opcoes.configurar || null; // p/ conferir token A

  async function estado(env) {
    let producao = false;
    try {
      const bruto = await loja.listar(env);
      const v = String(bruto.get(CHAVE_MODO) || '').trim().toLowerCase();
      producao = v === '1' || v === 'true' || v === 'producao';
    } catch { producao = false; } // sem banco ainda = desenvolvimento
    return { producao, desenvolvimento: !producao, acessoDireto: !producao };
  }

  async function chaveAssinatura(env) {
    const material = (env && (env.ADMIN_TOKEN || env.DATABASE_URL)) || '';
    if (!material) return null;
    const hash = await crypto.subtle.digest('SHA-256',
      new TextEncoder().encode('acesso-desenvolvimento:' + material));
    return crypto.subtle.importKey('raw', hash,
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  }

  async function emitir(env) {
    const modo = await estado(env);
    if (modo.producao) throw erro(403,
      'Projeto em produção: o acesso direto de desenvolvimento foi ' +
      'desligado. Entre com e-mail e senha (ou token Admin).');
    const chave = await chaveAssinatura(env);
    if (!chave) throw erro(503,
      'Servidor sem ADMIN_TOKEN/DATABASE_URL: acesso direto desligado');
    const expiraEm = Date.now() + VALIDADE_MS;
    const corpo = b64url(new TextEncoder().encode(JSON.stringify({
      tipo: 'desenvolvimento', exp: expiraEm,
      nonce: [...crypto.getRandomValues(new Uint8Array(8))]
        .map((b) => b.toString(16).padStart(2, '0')).join(''),
    })));
    const assinatura = await crypto.subtle.sign('HMAC', chave,
      new TextEncoder().encode(corpo));
    return { passe: corpo + '.' + b64url(assinatura), expiraEm };
  }

  function passeDaRequisicao(req) {
    const cab = req.headers.get(CABECALHO);
    if (cab) return cab.trim();
    for (const parte of (req.headers.get('cookie') || '').split(';')) {
      const i = parte.indexOf('=');
      if (i > 0 && parte.slice(0, i).trim() === COOKIE)
        return decodeURIComponent(parte.slice(i + 1).trim());
    }
    return '';
  }

  // Sessão de desenvolvimento válida AGORA (assinatura + prazo + modo).
  async function ehDesenvolvimento(req, env) {
    const passe = passeDaRequisicao(req);
    if (!passe) return false;
    const [corpo, assinatura] = passe.split('.');
    if (!corpo || !assinatura) return false;
    const chave = await chaveAssinatura(env);
    if (!chave) return false;
    let ok = false;
    try {
      ok = await crypto.subtle.verify('HMAC', chave,
        deB64url(assinatura), new TextEncoder().encode(corpo));
    } catch { return false; }
    if (!ok) return false;
    let dados = null;
    try {
      dados = JSON.parse(new TextDecoder().decode(deB64url(corpo)));
    } catch { return false; }
    if (!dados || dados.tipo !== 'desenvolvimento' ||
        !(dados.exp > Date.now())) return false;
    return !(await estado(env)).producao;
  }

  // Admin de verdade: token Admin válido (env ou letra A da
  // configurar) ou login de administrador com senha, conferido por
  // quem chama em autenticadoReal(req, env) -> boolean. Sessão de
  // desenvolvimento nunca conta aqui.
  async function ehAdminReal(req, env, autenticadoReal) {
    if (configurar) {
      const acesso = await configurar.estadoAcesso(req, env)
        .catch(() => null);
      if (acesso && acesso.tokenValido) return true;
    } else if (env.ADMIN_TOKEN) {
      const cab = req.headers.get('x-admin-token') ||
        (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (cab !== '' && cab === env.ADMIN_TOKEN) return true;
    }
    if (typeof autenticadoReal === 'function')
      return Boolean(await autenticadoReal(req, env).catch(() => false));
    return false;
  }

  async function definir(req, env, producao, autenticadoReal) {
    if (!(await ehAdminReal(req, env, autenticadoReal)))
      throw erro(401,
        'O interruptor "desenvolvimento acabou / produção" só muda ' +
        'com Admin de verdade: cole o token Admin (letra A) ou entre ' +
        'com login de administrador. Acesso direto não muda o modo.');
    await loja.salvar(env, CHAVE_MODO, producao ? '1' : '0');
    return estado(env);
  }

  async function tratar(req, env, opcoesTratar) {
    const caminho = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
    if (!['/api/modo', '/api/acesso-direto'].includes(caminho)) return null;
    try {
      if (req.method === 'OPTIONS') return json(204, {});
      if (caminho === '/api/modo' && req.method === 'GET')
        return json(200, Object.assign({ ok: true }, await estado(env)));
      if (caminho === '/api/acesso-direto' && req.method === 'POST') {
        const { passe, expiraEm } = await emitir(env);
        const seguro = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
        return json(200, { ok: true, desenvolvimento: true,
          acesso: passe, expiraEm,
          mensagem: 'Acesso direto de desenvolvimento liberado. ' +
            'Salvar chaves, aplicar e o interruptor de produção ' +
            'continuam pedindo o token Admin.' }, {
          'Set-Cookie': COOKIE + '=' + passe +
            '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
            Math.floor(VALIDADE_MS / 1000) + seguro });
      }
      if (caminho === '/api/modo' && req.method === 'POST') {
        const corpo = await req.json().catch(() => ({}));
        if (typeof corpo.producao !== 'boolean')
          throw erro(400, 'Informe { producao: true } para produção ' +
            'ou { producao: false } para voltar a desenvolvimento');
        const modo = await definir(req, env, corpo.producao,
          opcoesTratar && opcoesTratar.autenticadoReal);
        return json(200, Object.assign({ ok: true,
          mensagem: modo.producao
            ? 'Produção ligada: acesso direto desligado, senha/token ' +
              'exigidos. Para voltar, desligue aqui com o token Admin.'
            : 'Desenvolvimento ligado de novo: o botão de acesso ' +
              'direto voltou.' }, modo));
      }
      return json(405, { erro: 'Método não permitido em ' + caminho });
    } catch (e) {
      return json(e.status || 500, { erro: e.message || 'Erro interno' });
    }
  }

  // Módulos antigos que só conhecem o token Admin: com passe de
  // desenvolvimento válido, o servidor injeta o token POR DENTRO
  // (nunca sai para a tela) para o trabalho fluir igual. Rotas
  // sensíveis (salvar chave, aplicar, interruptor, redefinir senha,
  // usuários...) entram em `bloqueadas` e NUNCA são traduzidas:
  // nelas o passe continua não valendo nada.
  async function traduzirDesenvolvimento(req, env, bloqueadas) {
    if (!env.ADMIN_TOKEN) return req;
    const caminho = new URL(req.url).pathname;
    if ((bloqueadas || []).some((b) =>
      typeof b === 'string' ? caminho.startsWith(b) : b.test(caminho)))
      return req;
    const cab = req.headers.get('x-admin-token') ||
      (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (cab === env.ADMIN_TOKEN) return req; // Admin de verdade já veio
    if (!(await ehDesenvolvimento(req, env).catch(() => false))) return req;
    const cabecalhos = new Headers(req.headers);
    cabecalhos.set('x-admin-token', env.ADMIN_TOKEN);
    return new Request(req, { headers: cabecalhos });
  }

  return { estado, emitir, ehDesenvolvimento, ehAdminReal, definir,
    tratar, traduzirDesenvolvimento, CHAVE_MODO, CABECALHO, COOKIE };
}

if (typeof module !== 'undefined' && module.exports)
  module.exports = { criarAcesso, CHAVE_MODO, CABECALHO, COOKIE };
