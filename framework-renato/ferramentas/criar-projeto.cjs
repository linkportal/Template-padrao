#!/usr/bin/env node
// criar-projeto — automação de projeto novo no padrão Renato.
//
// PADRÃO (Renato, 2026-12-24): projeto novo nasce COMPLETO, sem cartão
// de pendências. Um comando dado o nome faz tudo pelas conexões
// autorizadas (Neon, GitHub e Cloudflare pelo conector do Muse):
//
//   node ferramentas/criar-projeto.cjs "Meu Projeto"
//
//   1. Neon: cria/localiza o projeto Neon próprio (um por projeto) e
//      o banco dele.
//   2. Configurar A–F preenchida: B) DATABASE_URL do banco novo,
//      A) ADMIN_TOKEN gerado, C) NEON_API_KEY, D) CLOUDFLARE_API_TOKEN
//      e E) CLOUDFLARE_ACCOUNT_ID copiados da configurar padrão só se
//      válidos (D inválido simplesmente não é copiado e não trava
//      nada), F) PASTA_BACKUP padrão. Segredos guardados
//      criptografados (AES-256-GCM).
//   3. Espaço de código: pasta local do template-projeto (framework
//      embutido, autossuficiente) + repo GitHub criado e empurrado
//      pelo conector, quando o App permite.
//   4. Worker inicial publicado no Cloudflare pelo conector, com os
//      secrets DATABASE_URL e ADMIN_TOKEN aplicados sem expor valor
//      (site simples + Admin de Configurações + API no ar).
//   5. VFP05: projeto registrado (uma informação por coluna) + os 4
//      objetos Deploy, Conexao, Espacos e Segredos (A–F só nome e
//      estado configurada/não, nenhum valor).
//
// Renato só desenha sistemas/projetos: não caça chave, não cadastra
// nada na mão, não recebe cartão para preencher. Idempotente: rodar
// de novo não duplica nem regenera o que já existe. Nenhum valor de
// chave é impresso, gravado em arquivo do repo ou devolvido no
// resultado — valores vivem só em memória do processo e nos secrets/
// configurar criptografada.
//
// --aposentar marca o projeto como aposentado no VFP05 e desliga a
// rota workers.dev, sem apagar banco, repo, Worker nem dados.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { CATALOGO, criptografar, descriptografar } = require('../api/configurar.cjs');
const { sqlNeon } = require('../api/neon.cjs');
const { montarWorker } = require('../api/servidor.cjs');
const Deploy = require('../objetos/Deploy.cjs');
const Conexao = require('../objetos/Conexao.cjs');
const Espacos = require('../objetos/Espacos.cjs');
const Segredos = require('../objetos/Segredos.cjs');

const VFP05_PADRAO = 'https://vfp05.linkportal.workers.dev';
const NEON_API = 'https://console.neon.tech/api/v2';
const RAIZ_FRAMEWORK = path.join(__dirname, '..');
const FONTES_PADRAO = ['motos', 'vfp']; // configurar padrão (A–F preenchidos)

function slugificar(nome) {
  return String(nome || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function analisarArgs(argv) {
  const opcoes = { dryRun: false, semVfp05: false, semPasta: false,
    semGithub: false, semWorker: false, semCopiar: false,
    publico: false, aposentar: false };
  const comValor = {
    '--neon-projeto': 'neonProjeto', '--repo': 'repo', '--pasta': 'pasta',
    '--url': 'url', '--descricao': 'descricao', '--plataforma': 'plataforma',
    '--space': 'space', '--banco': 'banco', '--branch': 'branch',
    '--backups': 'backups', '--backup': 'backups',
    '--vfp05-url': 'vfp05Url', '--fonte-configurar': 'fonteConfigurar',
  };
  const nomes = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opcoes.dryRun = true;
    else if (a === '--sem-vfp05') opcoes.semVfp05 = true;
    else if (a === '--sem-pasta') opcoes.semPasta = true;
    else if (a === '--sem-github') opcoes.semGithub = true;
    else if (a === '--sem-worker') opcoes.semWorker = true;
    else if (a === '--sem-copiar') opcoes.semCopiar = true;
    else if (a === '--publico') opcoes.publico = true;
    else if (a === '--aposentar') opcoes.aposentar = true;
    else if (a === '--ajuda' || a === '-h') opcoes.ajuda = true;
    else if (comValor[a]) {
      if (i + 1 >= argv.length) throw new Error('falta o valor de ' + a);
      opcoes[comValor[a]] = argv[++i];
    } else if (a.startsWith('--')) throw new Error('opção desconhecida: ' + a);
    else nomes.push(a);
  }
  opcoes.nome = nomes.join(' ').trim();
  return opcoes;
}

// Nome limpo: "Neon: kaiross" vira "kaiross" (o banco vai na coluna
// banco_de_dados, separado do nome — uma informação por coluna).
function limparNome(nomeBruto) {
  const bruto = String(nomeBruto || '').trim();
  const m = bruto.match(/^Neon\s*:\s*(\S.*)$/i);
  return m ? m[1].trim() : bruto;
}

function nomeRepoPadrao(nome) {
  const partes = slugificar(nome).split('-').filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  return partes.join('') || 'Projeto';
}

// Plano derivado do nome + opções (sem tocar em rede nem disco).
function montarPlano(opcoes) {
  const nome = limparNome(opcoes.nome);
  if (!nome) throw new Error('informe o nome do projeto, ex.: node ferramentas/criar-projeto.cjs "Meu Projeto"');
  const slug = slugificar(nome);
  if (!slug) throw new Error('nome do projeto sem letras/números aproveitáveis: "' + nome + '"');
  const repo = (opcoes.repo || '').trim();
  if (repo && !/^[^\s/]+\/[^\s/]+$/.test(repo))
    throw new Error('--repo precisa ser dono/repo (ex.: linkportal/MeuProjeto)');
  const url = (opcoes.url || '').trim();
  if (url && !/^https?:\/\/[^\s]+$/.test(url))
    throw new Error('--url precisa ser um endereço http(s) válido');
  const pasta = opcoes.pasta
    ? path.resolve(opcoes.pasta)
    : path.join(RAIZ_FRAMEWORK, '..', slug);
  return {
    nome, slug,
    descricao: (opcoes.descricao || '').trim() ||
      'Projeto ' + nome + ' no padrão Renato (site simples + Admin de Configurações, um projeto Neon próprio).',
    neonProjeto: (opcoes.neonProjeto || '').trim() || slug,
    banco: (opcoes.banco || '').trim() || slug.replace(/-/g, '_'),
    bancoInformado: Boolean((opcoes.banco || '').trim()),
    branch: (opcoes.branch || '').trim(),
    repo,
    repoNome: repo ? repo.split('/')[1] : nomeRepoPadrao(nome),
    pasta,
    url,
    plataforma: (opcoes.plataforma || 'cloudflare-worker').trim(),
    space: (opcoes.space || '').trim(),
    backups: (opcoes.backups || '').trim() || path.join(pasta, 'backups'),
    worker: slug.endsWith('-api') ? slug : slug + '-api',
    vfp05Url: (opcoes.vfp05Url || VFP05_PADRAO).replace(/\/+$/, ''),
    fontes: (opcoes.fonteConfigurar || '').trim()
      ? opcoes.fonteConfigurar.split(',').map((s) => s.trim()).filter(Boolean)
      : FONTES_PADRAO.slice(),
  };
}

function resumoSegredos(estados) {
  return CATALOGO.map((c) =>
    c.letra + ' ' + (estados && estados[c.nome] ? 'sim' : 'não')).join(' · ');
}

// Registro na tabela projetos do VFP05: uma informação por coluna,
// para o grid ordenar clicando no cabeçalho. segredos é só o resumo
// A-F configurada/não — nenhum valor entra aqui.
function payloadProjeto(plano, neon, estados) {
  const estado = plano.url ? 'ativo' : 'vazio';
  return {
    nome: plano.nome,
    descritivo: plano.descricao,
    status: estado,
    banco_de_dados: (neon && neon.nome) || plano.neonProjeto,
    deploy: plano.url || plano.plataforma,
    espacos: plano.repo || plano.pasta || plano.space || '',
    segredos: resumoSegredos(estados),
    backups: plano.backups,
    estado,
  };
}

// Payloads dos 4 objetos (validados pelas definições de objetos/*.cjs).
function payloadsObjetos(plano, idProjeto, neon, estados) {
  const projetoNeon = neon && neon.id && neon.nome && neon.id !== neon.nome
    ? neon.nome + ' (' + neon.id + ')' : (neon && (neon.nome || neon.id)) || plano.neonProjeto;
  const deploy = {
    id_projeto: idProjeto, plataforma: plano.plataforma,
    ...(plano.url ? { url: plano.url, health_url: plano.url.replace(/\/+$/, '') + '/api/health' } : {}),
    comando_publicar: 'node ferramentas/criar-projeto.cjs "' + plano.nome + '" (framework-renato, pelo conector)',
    status: plano.url ? 'ativo' : 'vazio',
    observacao: plano.url
      ? 'Worker ' + plano.worker + ' publicado pela automação de projeto novo, secrets aplicados sem expor valor.'
      : 'Ainda sem site no ar.',
  };
  const conexao = {
    id_projeto: idProjeto, provedor: 'neon-postgres',
    projeto_neon: projetoNeon, banco_dados: (neon && neon.banco) || plano.banco,
    ...(plano.branch || (neon && neon.branch) ? { branch: plano.branch || neon.branch } : {}),
    timeout_ms: 10000,
    observacao: 'Um projeto Neon só deste projeto, com a tabela configurar A–F preenchida pela automação. A connection string é segredo (letra B), não mora aqui.',
  };
  const espacos = {
    id_projeto: idProjeto, branch: 'main',
    ...(plano.repo ? { repositorio: plano.repo } : {}),
    pasta_local: plano.pasta,
    ...(plano.space ? { space: plano.space } : {}),
    pasta_backup: plano.backups,
    observacao: 'Pasta criada a partir de template-projeto do framework-renato (framework embutido).',
  };
  const segredos = CATALOGO.map((c) => ({
    id_projeto: idProjeto, chave: c.nome,
    onde_pegar: c.ondePegar + (c.link ? ' — ' + c.link : ''),
    configurada: Boolean(estados && estados[c.nome]),
  }));
  Deploy.validar(deploy, false);
  Conexao.validar(conexao, false);
  Espacos.validar(espacos, false);
  segredos.forEach((s) => Segredos.validar(s, false));
  return { deploy, conexao, espacos, segredos };
}

// ------------------------------------------------------------------
// Clientes das conexões autorizadas. Valores de chave nunca são
// impressos: viajam só em memória / pipe / argumento de subprocesso.
// ------------------------------------------------------------------

async function chamarJson(fetchImpl, url, opcoes) {
  const r = await fetchImpl(url, opcoes);
  const dados = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = (dados && (dados.erro || dados.error || dados.message)) || ('HTTP ' + r.status);
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return dados;
}
const comoLista = (dados) => Array.isArray(dados) ? dados
  : (dados && (dados.linhas || dados.dados || dados.items)) || [];
const comoRegistro = (dados) => Array.isArray(dados) ? dados[0]
  : (dados && (dados.linha || dados.registro || dados.dados)) || dados;

// API do Neon: NEON_API_KEY no ambiente, ou o conector autorizado do
// Muse (ferramentas/neon-conector.py, chave no cofre por surrogate).
function clienteNeonPadrao(ctx) {
  const chave = ctx.env.NEON_API_KEY;
  if (chave) {
    return async (metodo, caminho, corpo) => chamarJson(ctx.fetchImpl,
      NEON_API + caminho, {
        method: metodo,
        headers: { Authorization: 'Bearer ' + chave,
          'Content-Type': 'application/json', Accept: 'application/json' },
        ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}),
      });
  }
  const ajudante = path.join(__dirname, 'neon-conector.py');
  if (!fs.existsSync('/opt/muse/skills/custom-connector-setup/bin/dynamic_credentials.py'))
    return null;
  return async (metodo, caminho, corpo) => {
    const r = spawnSync('python3', [ajudante], {
      input: JSON.stringify({ metodo, caminho, corpo }),
      encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
    if (r.error) throw r.error;
    let saida = null;
    try { saida = JSON.parse(r.stdout); } catch { /* abaixo */ }
    if (!saida) throw new Error('conector Neon não respondeu (código ' + r.status + ')');
    if (saida.status >= 400)
      throw Object.assign(new Error((saida.dados && saida.dados.erro) ||
        ('Neon HTTP ' + saida.status)), { status: saida.status });
    return saida.dados;
  };
}

// Valida uma chave copiada antes de copiar: C na API do Neon, D no
// verify do Cloudflare, E pelo formato. Só devolve sim/não.
async function validarChavePadrao(fetchImpl, nome, valor) {
  try {
    if (nome === 'NEON_API_KEY') {
      const r = await fetchImpl(NEON_API + '/projects?limit=1',
        { headers: { Authorization: 'Bearer ' + valor, Accept: 'application/json' } });
      return r.ok;
    }
    if (nome === 'CLOUDFLARE_API_TOKEN') {
      const r = await fetchImpl('https://api.cloudflare.com/client/v4/user/tokens/verify',
        { headers: { Authorization: 'Bearer ' + valor } });
      const d = await r.json().catch(() => ({}));
      return Boolean(r.ok && d.success && d.result && d.result.status === 'active');
    }
    if (nome === 'CLOUDFLARE_ACCOUNT_ID') return /^[0-9a-f]{32}$/i.test(valor);
    return Boolean(valor);
  } catch { return false; }
}

function executarCli(comando, args, entrada) {
  const r = spawnSync(comando, args, {
    input: entrada, encoding: 'utf8', timeout: 300000,
    maxBuffer: 32 * 1024 * 1024 });
  if (r.error) throw r.error;
  return r;
}
function textoConector(saida) {
  // Formato dos conectores Muse: {result:{content:[{text:"..."}]}}
  try {
    const d = JSON.parse(saida);
    const conteudo = (d.result && d.result.content) || d.content || [];
    const texto = conteudo.map((c) => c.text || '').join('');
    return texto ? JSON.parse(texto) : d;
  } catch { return null; }
}

// GitHub pelo conector autorizado (/opt/hatch/bin/github).
function clienteGithubPadrao() {
  const bin = '/opt/hatch/bin/github';
  if (!fs.existsSync(bin)) return null;
  const chamar = (comando, nome, args) => {
    const r = executarCli(bin,
      [comando, '--name', nome, '--arguments-json', JSON.stringify(args)]);
    const dados = textoConector(r.stdout);
    if (r.status !== 0 || !dados)
      throw new Error('GitHub ' + nome + ' falhou: ' +
        String(r.stderr || r.stdout || '').slice(0, 300));
    return dados;
  };
  return {
    async dono() { return (await chamar('call-read-tool', 'get_me', {})).login; },
    async existe(owner, repo) {
      // search_repositories com repo: falha quando o repo não existe;
      // ler o README distingue existe/não existe sem erro de validação.
      try {
        await chamar('call-read-tool', 'get_file_contents',
          { owner, repo, path: 'README.md' });
        return true;
      } catch { return false; }
    },
    async criar(owner, repo, opcoes) {
      return chamar('call-tool', 'create_repository', {
        name: repo, private: !opcoes.publico, autoInit: true,
        description: opcoes.descricao });
    },
    async empurrar(owner, repo, arquivos, mensagem) {
      return chamar('call-tool', 'push_files', {
        owner, repo, branch: 'main', message: mensagem,
        files: arquivos.map((a) => ({ path: a.caminho, content: a.conteudo })) });
    },
  };
}

// Cloudflare pelo conector autorizado (/opt/hatch/bin/cloudflare).
// O código executado leva os secrets só no argumento do subprocesso:
// nunca impresso, nunca no resultado, nunca em arquivo.
function clienteCloudflarePadrao() {
  const bin = '/opt/hatch/bin/cloudflare';
  if (!fs.existsSync(bin)) return null;
  const executar = (codigo) => {
    const r = executarCli(bin, ['execute', '--arguments-json',
      JSON.stringify({ code: codigo })]);
    const dados = textoConector(r.stdout);
    if (r.status !== 0 || !dados)
      throw new Error('Cloudflare execute falhou: ' +
        String(r.stderr || r.stdout || '').slice(0, 300));
    return dados;
  };
  return {
    async publicar({ worker, codigo, segredos }) {
      const js = 'async () => {' +
        'const codigo = ' + JSON.stringify(codigo) + ';' +
        'const segredos = ' + JSON.stringify(segredos) + ';' +
        'const form = new FormData();' +
        'form.append("metadata", new Blob([JSON.stringify({' +
        '  main_module: "worker.js",' +
        '  compatibility_date: "2025-01-01", bindings: [] })],' +
        '  { type: "application/json" }));' +
        'form.append("worker.js", new Blob([codigo],' +
        '  { type: "application/javascript+module" }), "worker.js");' +
        'await cloudflare.request({ method: "PUT",' +
        '  path: `/accounts/${accountId}/workers/scripts/' + worker + '`, body: form });' +
        'for (const [nome, texto] of Object.entries(segredos)) {' +
        '  await cloudflare.request({ method: "PUT",' +
        '    path: `/accounts/${accountId}/workers/scripts/' + worker + '/secrets`,' +
        '    body: { name: nome, text: texto, type: "secret_text" } });' +
        '}' +
        'await cloudflare.request({ method: "POST",' +
        '  path: `/accounts/${accountId}/workers/scripts/' + worker + '/subdomain`,' +
        '  body: { enabled: true } });' +
        'const sub = await cloudflare.request({ method: "GET",' +
        '  path: `/accounts/${accountId}/workers/subdomain` });' +
        'return { subdominio: sub.result.subdomain };' +
        '}';
      const r = executar(js);
      return { url: 'https://' + worker + '.' + r.subdominio + '.workers.dev' };
    },
    async desativarRota(worker) {
      executar('async () => { await cloudflare.request({ method: "POST",' +
        ' path: `/accounts/${accountId}/workers/scripts/' + worker + '/subdomain`,' +
        ' body: { enabled: false } }); return { ok: true }; }');
    },
  };
}

// ------------------------------------------------------------------
// Neon: projeto próprio + banco. Connection string só em memória.
// ------------------------------------------------------------------
// Projeto Neon recém-criado fica provisionando: criar banco logo em
// seguida devolve "conflicting operations". Espera e tenta de novo.
async function neonComEspera(fn) {
  let ultimoErro;
  for (let i = 0; i < 24; i++) {
    try { return await fn(); }
    catch (e) {
      ultimoErro = e;
      if (!/conflicting operations|running operations|provision/i.test(e.message))
        throw e;
      await new Promise((res) => setTimeout(res, 5000));
    }
  }
  throw ultimoErro;
}

async function passoNeon(plano, ctx) {
  const apiBruta = ctx.neonApi;
  const api = (metodo, caminho, corpo) =>
    neonComEspera(() => apiBruta(metodo, caminho, corpo));
  if (!api) throw new Error('sem conexão Neon autorizada nem NEON_API_KEY no ambiente');
  const lista = await api('GET', '/projects?limit=100');
  const projetos = lista.projects || comoLista(lista);
  let projeto = projetos.find((p) => p.id === plano.neonProjeto) ||
    projetos.find((p) => String(p.name || '').toLowerCase() === plano.neonProjeto.toLowerCase()) ||
    projetos.find((p) => slugificar(p.name) === slugificar(plano.neonProjeto));
  let criado = false;
  if (!projeto) {
    const r = await api('POST', '/projects', { project: { name: plano.neonProjeto } });
    projeto = r.project || {};
    criado = true;
  }
  const branches = (await api('GET',
    '/projects/' + projeto.id + '/branches')).branches || [];
  const branch = branches.find((b) => b.name === plano.branch) ||
    branches.find((b) => b.primary) || branches[0];
  if (!branch) throw new Error('projeto Neon sem branch: ' + projeto.name);
  let bancos = (await api('GET', '/projects/' + projeto.id +
    '/branches/' + branch.id + '/databases')).databases || [];
  const dono = (bancos[0] && bancos[0].owner_name) || 'neondb_owner';
  let banco = bancos.find((b) => b.name === plano.banco);
  if (!banco && !plano.bancoInformado && !criado) {
    // Projeto que já existia: se algum banco dele já tem a configurar
    // preenchida, é esse o banco do projeto — não cria outro vazio.
    for (const candidato of bancos) {
      const uri = await uriConexao(api, projeto.id, branch.id, candidato);
      if (uri && await temConfigurarPreenchida(ctx, uri)) {
        banco = candidato;
        banco._uri = uri;
        break;
      }
    }
  }
  if (!banco) {
    await api('POST', '/projects/' + projeto.id + '/branches/' + branch.id +
      '/databases', { database: { name: plano.banco, owner_name: dono } });
    banco = { name: plano.banco, owner_name: dono };
    ctx.passos.push({ item: 'Banco Neon', estado: 'criado',
      detalhe: 'banco "' + plano.banco + '" no projeto "' + projeto.name + '"' });
  } else {
    ctx.passos.push({ item: 'Banco Neon', estado: 'já existia',
      detalhe: 'banco "' + banco.name + '" no projeto "' + projeto.name + '"' });
  }
  const connectionString = banco._uri ||
    await uriConexao(api, projeto.id, branch.id, banco);
  if (!connectionString)
    throw new Error('Neon não devolveu a connection string do banco ' + banco.name);
  ctx.passos.push({ item: 'Projeto Neon', estado: criado ? 'criado' : 'já existia',
    detalhe: '"' + projeto.name + '" (' + projeto.id + '), um projeto Neon só deste projeto' });
  return { id: projeto.id, nome: projeto.name, banco: banco.name,
    branch: branch.name, connectionString };
}

async function uriConexao(api, projetoId, branchId, banco) {
  const q = '?branch_id=' + encodeURIComponent(branchId) +
    '&database_name=' + encodeURIComponent(banco.name) +
    '&role_name=' + encodeURIComponent(banco.owner_name || 'neondb_owner');
  const d = await api('GET', '/projects/' + projetoId + '/connection_uri' + q);
  return d && d.uri;
}

function sqlDe(ctx, connectionString) {
  return ctx.sqlImpl
    ? (query, params) => ctx.sqlImpl(connectionString, query, params)
    : (query, params) => sqlNeon({ DATABASE_URL: connectionString }, query, params);
}

async function colunasConfigurar(sql) {
  const rows = await sql(
    "select column_name from information_schema.columns where table_schema='public' and table_name='configurar'", []);
  const nomes = rows.map((r) => r.column_name);
  return {
    chave: ['chave', 'nome', 'key', 'item'].find((c) => nomes.includes(c)),
    valor: ['valor', 'value', 'conteudo'].find((c) => nomes.includes(c)),
  };
}

async function temConfigurarPreenchida(ctx, connectionString) {
  try {
    const sql = sqlDe(ctx, connectionString);
    const col = await colunasConfigurar(sql);
    if (!col.chave || !col.valor) return false;
    const rows = await sql('select count(*)::int as n from configurar where ' +
      col.valor + " is not null and " + col.valor + " <> ''", []);
    return rows.length && rows[0].n > 0;
  } catch { return false; }
}

// Configurar padrão: a fonte de onde C/D/E são copiados (só o
// válido). Procura nos projetos fonte o banco cuja configurar tem
// mais chaves A–F preenchidas. Valores só em memória.
async function buscarFontePadrao(plano, ctx) {
  if (ctx.fonteValores) return ctx.fonteValores();
  const api = ctx.neonApi;
  if (!api) return null;
  const lista = await api('GET', '/projects?limit=100');
  const projetos = lista.projects || comoLista(lista);
  let melhor = null;
  for (const nomeFonte of plano.fontes) {
    for (const projeto of projetos.filter((p) =>
      String(p.name || '').toLowerCase() === nomeFonte.toLowerCase())) {
      if (projeto.name === plano.neonProjeto) continue;
      const branches = (await api('GET',
        '/projects/' + projeto.id + '/branches')).branches || [];
      const branch = branches.find((b) => b.primary) || branches[0];
      if (!branch) continue;
      const bancos = (await api('GET', '/projects/' + projeto.id +
        '/branches/' + branch.id + '/databases')).databases || [];
      for (const banco of bancos) {
        try {
          const uri = await uriConexao(api, projeto.id, branch.id, banco);
          if (!uri) continue;
          const sql = sqlDe(ctx, uri);
          const col = await colunasConfigurar(sql);
          if (!col.chave || !col.valor) continue;
          const rows = await sql('select ' + col.chave + ' as k, ' +
            col.valor + ' as v from configurar', []);
          const valores = {};
          for (const r of rows) if (r.v) valores[r.k] = r.v;
          const preenchidas = CATALOGO.filter((c) => valores[c.nome]).length;
          if (preenchidas && (!melhor || preenchidas > melhor.preenchidas))
            melhor = { valores, preenchidas,
              origem: projeto.name + '/' + banco.name };
        } catch { /* banco sem configurar: segue procurando */ }
      }
    }
    if (melhor && melhor.preenchidas >= 5) break;
  }
  return melhor;
}

// ------------------------------------------------------------------
// Configurar A–F preenchida. Só completa o que falta (B sempre aponta
// para o banco deste projeto); o que o Renato trocou na mão fica.
// ------------------------------------------------------------------
async function passoConfigurar(plano, neon, ctx) {
  const sql = sqlDe(ctx, neon.connectionString);
  await sql('create table if not exists configurar (chave text primary key, valor text, atualizado_em timestamptz default now())', []);
  const col = await colunasConfigurar(sql);
  if (!col.chave || !col.valor)
    throw new Error('tabela configurar sem colunas de chave/valor reconhecidas');
  const rows = await sql('select ' + col.chave + ' as k, ' + col.valor +
    ' as v from configurar', []);
  const existentes = new Map(rows.map((r) => [r.k, r.v]));
  const envCrypto = { DATABASE_URL: neon.connectionString,
    CHAVE_INTERNA: ctx.env.CHAVE_INTERNA };
  const finais = {};
  const origem = {};
  for (const c of CATALOGO) {
    const bruto = existentes.get(c.nome);
    if (bruto) {
      try { finais[c.nome] = await descriptografar(envCrypto, bruto); }
      catch { finais[c.nome] = null; } // ilegível: regenera/recopia abaixo
      if (finais[c.nome]) origem[c.nome] = 'já estava';
    }
  }
  // B) banco deste projeto, sempre.
  finais.DATABASE_URL = neon.connectionString;
  origem.DATABASE_URL = 'banco novo deste projeto';
  // A) gerado quando falta/ilegível; nunca regenera token válido.
  if (!finais.ADMIN_TOKEN) {
    finais.ADMIN_TOKEN = crypto.randomBytes(32).toString('base64url');
    origem.ADMIN_TOKEN = 'gerado pela automação';
  }
  // F) padrão.
  if (!finais.PASTA_BACKUP) {
    finais.PASTA_BACKUP = plano.backups;
    origem.PASTA_BACKUP = 'padrão';
  }
  // C/D/E) copiados da configurar padrão (ou do ambiente) só se válidos.
  const faltam = ['NEON_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']
    .filter((n) => !finais[n]);
  if (faltam.length && !ctx.opcoes.semCopiar) {
    const fonte = await buscarFontePadrao(plano, ctx).catch(() => null);
    for (const nome of faltam) {
      const candidato = (fonte && fonte.valores[nome]) || ctx.env[nome];
      if (!candidato) continue;
      let valor = candidato;
      try { valor = await descriptografar(envCrypto, candidato); }
      catch { continue; }
      if (await ctx.validarChave(nome, valor)) {
        finais[nome] = valor;
        origem[nome] = 'copiada válida da configurar padrão' +
          (fonte && fonte.origem ? ' (' + fonte.origem + ')' : '');
      } else {
        origem[nome] = 'não copiada: a guardada na fonte está inválida ' +
          '(não trava nada; quem publica é o conector autorizado)';
      }
    }
  }
  // Grava só o que mudou/faltava, em UMA escrita em lote (nada
  // picado); segredo sempre criptografado.
  const gravar = [];
  for (const c of CATALOGO) {
    const valor = finais[c.nome];
    if (!valor) {
      if (!existentes.has(c.nome)) gravar.push([c.nome, null]);
      continue;
    }
    if (existentes.has(c.nome) && origem[c.nome] === 'já estava') continue;
    gravar.push([c.nome, c.segredo ? await criptografar(envCrypto, valor) : valor]);
  }
  if (gravar.length) {
    const marcas = gravar.map((_, i) => '($' + (2 * i + 1) + ', $' + (2 * i + 2) + ')');
    const params = gravar.flat();
    try {
      await sql('insert into configurar (' + col.chave + ', ' + col.valor +
        ') values ' + marcas.join(', ') + ' on conflict (' + col.chave +
        ') do update set ' + col.valor + ' = excluded.' + col.valor, params);
    } catch {
      // Tabela antiga sem chave única na coluna de nome: lote vira
      // update/insert por linha, só neste caso.
      for (const [nome, guardado] of gravar) {
        if (existentes.has(nome))
          await sql('update configurar set ' + col.valor + ' = $2 where ' +
            col.chave + ' = $1', [nome, guardado]);
        else
          await sql('insert into configurar (' + col.chave + ', ' + col.valor +
            ') values ($1, $2)', [nome, guardado]);
      }
    }
  }
  const estados = {};
  for (const c of CATALOGO) estados[c.nome] = Boolean(finais[c.nome]);
  ctx.passos.push({ item: 'Configurar A–F', estado: 'preenchida',
    detalhe: CATALOGO.map((c) => c.letra + ') ' + c.nome + ': ' +
      (estados[c.nome] ? 'configurada (' + (origem[c.nome] || '') + ')'
        : (origem[c.nome] || 'não configurada'))).join('; ') +
      '. Valores criptografados, nenhum exibido.' });
  return { estados,
    segredos: { DATABASE_URL: finais.DATABASE_URL,
      ADMIN_TOKEN: finais.ADMIN_TOKEN } };
}

// ------------------------------------------------------------------
// Espaço de código: pasta do template (framework embutido) + repo.
// ------------------------------------------------------------------
const VENDOR = [
  ['generica.cjs', 'generica.cjs'],
  ['acesso.cjs', 'acesso.cjs'],
  ['nucleo.cjs', 'nucleo.cjs'],
  ['configurar.cjs', 'configurar.cjs'],
  ['neon.cjs', 'neon.cjs'],
  ['servidor.cjs', 'servidor-framework.cjs'],
];

function passoPasta(plano, ctx) {
  const fsImpl = ctx.fsImpl;
  const template = path.join(RAIZ_FRAMEWORK, 'template-projeto');
  const existia = fsImpl.existsSync(plano.pasta) &&
    fsImpl.readdirSync(plano.pasta).length > 0;
  if (!existia) {
    fsImpl.cpSync(template, plano.pasta, { recursive: true });
    const servidor = path.join(plano.pasta, 'api', 'servidor.cjs');
    fsImpl.writeFileSync(servidor, fsImpl.readFileSync(servidor, 'utf8')
      .replace(/meu-projeto-api/g, plano.worker));
    const indice = path.join(plano.pasta, 'public', 'index.html');
    if (fsImpl.existsSync(indice))
      fsImpl.writeFileSync(indice, fsImpl.readFileSync(indice, 'utf8')
        .replace(/Meu projeto/g, plano.nome));
    const leiaMe = path.join(plano.pasta, 'README.md');
    if (fsImpl.existsSync(leiaMe))
      fsImpl.writeFileSync(leiaMe, fsImpl.readFileSync(leiaMe, 'utf8')
        .replace(/^# Projeto novo.*$/m, '# ' + plano.nome + ' — padrão Renato'));
  }
  // Framework embutido: repo autossuficiente. Só cria o que falta,
  // nunca sobrescreve edição do projeto.
  for (const [origem, destino] of VENDOR) {
    const alvo = path.join(plano.pasta, 'api', destino);
    if (!fsImpl.existsSync(alvo))
      fsImpl.copyFileSync(path.join(RAIZ_FRAMEWORK, 'api', origem), alvo);
  }
  ctx.passos.push({ item: 'Pasta local', estado: existia ? 'já existia' : 'criada',
    detalhe: plano.pasta + ' (template-projeto + framework embutido, serviço ' +
      plano.worker + ')' });
}

function arquivosDoRepo(plano, ctx) {
  const fsImpl = ctx.fsImpl;
  const arquivos = [];
  const incluir = (relativo) => {
    const caminho = path.join(plano.pasta, relativo);
    if (fsImpl.existsSync(caminho))
      arquivos.push({ caminho: relativo.split(path.sep).join('/'),
        conteudo: fsImpl.readFileSync(caminho, 'utf8') });
  };
  ['README.md', '.gitignore', 'api/servidor.cjs', 'api/generica.cjs',
   'api/acesso.cjs', 'api/nucleo.cjs',
   'api/configurar.cjs', 'api/neon.cjs', 'api/servidor-framework.cjs',
   'public/index.html', 'public/admin.html'].forEach(incluir);
  return arquivos;
}

async function passoGithub(plano, ctx) {
  if (!ctx.github) throw new Error('conector GitHub não disponível nesta máquina');
  const owner = plano.repo ? plano.repo.split('/')[0] : await ctx.github.dono();
  const repo = plano.repoNome;
  const existia = await ctx.github.existe(owner, repo);
  if (!existia) {
    try {
      await ctx.github.criar(owner, repo,
        { publico: ctx.opcoes.publico, descricao: plano.descricao });
    } catch (e) {
      // App do GitHub sem permissão de criar repo (403): o espaço de
      // código é a pasta local e o resto nasce completo do mesmo
      // jeito — sem cartão, sem travar o projeto.
      if (!/403|not accessible by integration/i.test(e.message)) throw e;
      plano.repo = '';
      ctx.passos.push({ item: 'Repo GitHub', estado: 'não criado (App sem permissão)',
        detalhe: 'o App do GitHub não pode criar repositórios (403); ' +
          'código na pasta local ' + plano.pasta + ', pronto para empurrar ' +
          'quando o repo existir e estiver selecionado no App' });
      return;
    }
  }
  plano.repo = owner + '/' + repo;
  const arquivos = arquivosDoRepo(plano, ctx);
  await ctx.github.empurrar(owner, repo, arquivos,
    'Projeto ' + plano.nome + ' nasce completo (framework-renato)');
  ctx.passos.push({ item: 'Repo GitHub', estado: existia ? 'já existia' : 'criado',
    detalhe: plano.repo + ' (' + (ctx.opcoes.publico ? 'público' : 'privado') +
      '), ' + arquivos.length + ' arquivos do template empurrados, nenhum segredo' });
}

// ------------------------------------------------------------------
// Worker inicial no Cloudflare pelo conector, secrets aplicados.
// ------------------------------------------------------------------
async function passoWorker(plano, configurar, ctx) {
  if (!ctx.cloudflare) throw new Error('conector Cloudflare não disponível nesta máquina');
  const fsImpl = ctx.fsImpl;
  const ler = (rel) => {
    const p = path.join(plano.pasta, rel);
    return fsImpl.existsSync(p) ? fsImpl.readFileSync(p, 'utf8') : '';
  };
  const codigo = montarWorker({
    servico: plano.worker, versao: '0.1.0',
    tabelas: ['produtos', 'categorias', 'settings'],
    publicas: ['produtos', 'categorias', 'settings'],
    paginas: { index: ler('public/index.html'), admin: ler('public/admin.html') },
  });
  const { url } = await ctx.cloudflare.publicar({
    worker: plano.worker, codigo, segredos: configurar.segredos });
  plano.url = url;
  // Conferência ao vivo: health + Admin travado sem token + estados
  // A–F com o token gerado (só estados voltam, nenhum valor).
  let health = null;
  for (let i = 0; i < 10 && !health; i++) {
    try {
      const r = await ctx.fetchImpl(url + '/api/health');
      if (r.ok) health = await r.json().catch(() => ({}));
    } catch { /* propagando */ }
    if (!health) await new Promise((res) => setTimeout(res, 3000));
  }
  let estadosAdmin = null;
  if (health) {
    const r = await ctx.fetchImpl(url + '/api/configurar',
      { headers: { 'X-Admin-Token': configurar.segredos.ADMIN_TOKEN } });
    if (r.ok) {
      const d = await r.json().catch(() => ({}));
      estadosAdmin = (d.chaves || []).map((c) =>
        c.letra + ' ' + (c.configurada ? 'sim' : 'não')).join(' · ');
    }
  }
  ctx.passos.push({ item: 'Worker Cloudflare', estado: 'publicado',
    detalhe: plano.worker + ' em ' + url + ', secrets DATABASE_URL e ' +
      'ADMIN_TOKEN aplicados pelo conector sem expor valor' +
      (health ? '; health: database=' + (health.database || '?') +
        ', escrita=' + (health.escrita || '?') : '; health ainda propagando') +
      (estadosAdmin ? '; Admin A–F: ' + estadosAdmin : '') });
  return url;
}

// ------------------------------------------------------------------
// VFP05: projeto + Deploy/Conexao/Espacos/Segredos, idempotente.
// ------------------------------------------------------------------
async function passoVfp05(plano, neon, estados, ctx) {
  const base = plano.vfp05Url;
  const cab = { 'Content-Type': 'application/json' };
  const projetos = comoLista(await chamarJson(ctx.fetchImpl, base + '/api/projetos', {}));
  let projeto = projetos.find((p) =>
    limparNome(p.nome).toLowerCase() === plano.nome.toLowerCase());
  const registro = payloadProjeto(plano, neon, estados);
  if (projeto) {
    const mesclado = { ...registro };
    for (const campo of Object.keys(registro)) {
      if (campo === 'nome' || campo === 'segredos') continue;
      if (String(projeto[campo] || '').trim()) mesclado[campo] = projeto[campo];
    }
    if (plano.url) { // automação acabou de publicar: deploy/estado atualizam
      mesclado.deploy = plano.url;
      if (projeto.status !== 'aposentado') {
        mesclado.estado = 'ativo'; mesclado.status = 'ativo';
      }
    } else if (!String(projeto.estado || '').trim() &&
               String(projeto.status || '').trim()) {
      mesclado.estado = projeto.status;
    }
    if (projeto.status === 'aposentado') {
      mesclado.estado = 'concluido'; mesclado.status = 'aposentado';
    }
    const mudou = Object.keys(registro).some((campo) =>
      String(projeto[campo] || '') !== String(mesclado[campo] || ''));
    if (mudou)
      projeto = comoRegistro(await chamarJson(ctx.fetchImpl,
        base + '/api/projetos/' + projeto.id,
        { method: 'PUT', headers: cab, body: JSON.stringify(mesclado) }));
    ctx.passos.push({ item: 'VFP05: projeto', estado: 'já existia',
      detalhe: '"' + projeto.nome + '" (id ' + projeto.id + ') reaproveitado' +
        (mudou ? ', colunas atualizadas (uma informação por coluna)' : '') });
  } else {
    projeto = comoRegistro(await chamarJson(ctx.fetchImpl, base + '/api/projetos',
      { method: 'POST', headers: cab, body: JSON.stringify(registro) }));
    ctx.passos.push({ item: 'VFP05: projeto', estado: 'criado',
      detalhe: '"' + plano.nome + '" (id ' + projeto.id + '), nome limpo, ' +
        'banco_de_dados, deploy, espacos, segredos (resumo A–F), backups e estado' });
  }
  const idProjeto = Number(projeto.id);
  if (!Number.isInteger(idProjeto) || idProjeto <= 0)
    throw new Error('VFP05 não devolveu o id do projeto');
  const payloads = payloadsObjetos(plano, idProjeto, neon, estados);
  const rotas = [
    ['Deploy', 'deploy', [payloads.deploy],
      (l, n) => l.plataforma === n.plataforma,
      (l, n) => (n.url && l.url !== n.url) ? { url: n.url, health_url: n.health_url, status: 'ativo' } : null],
    ['Conexao', 'conexao', [payloads.conexao],
      (l, n) => (l.banco_dados || '') === n.banco_dados &&
        (n.projeto_neon.startsWith(l.projeto_neon || '\0') ||
         (l.projeto_neon || '').startsWith(n.projeto_neon)),
      (l, n) => (l.projeto_neon !== n.projeto_neon || !l.branch)
        ? { projeto_neon: n.projeto_neon, branch: n.branch || '' } : null],
    ['Espacos', 'espacos', [payloads.espacos],
      (l, n) => (n.repositorio && l.repositorio === n.repositorio) ||
        (n.pasta_local && l.pasta_local === n.pasta_local),
      (l, n) => (n.repositorio && !l.repositorio)
        ? { repositorio: n.repositorio } : null],
    ['Segredos', 'segredos', payloads.segredos,
      (l, n) => l.chave === n.chave,
      (l, n) => Boolean(l.configurada) !== Boolean(n.configurada)
        ? { configurada: n.configurada } : null],
  ];
  for (const [nomeObjeto, rota, novos, mesmo, atualizar] of rotas) {
    const existentes = comoLista(await chamarJson(ctx.fetchImpl,
      base + '/api/' + rota + '?id_projeto=' + idProjeto, {}))
      .filter((l) => Number(l.id_projeto) === idProjeto);
    let criados = 0, reaproveitados = 0, atualizados = 0, estadoNaoGravado = 0;
    for (const novo of novos) {
      const existente = existentes.find((l) => mesmo(l, novo));
      if (!existente) {
        try {
          await chamarJson(ctx.fetchImpl, base + '/api/' + rota,
            { method: 'POST', headers: cab, body: JSON.stringify(novo) });
        } catch (e) {
          // VFP05 ao vivo ainda sem o campo de estado em Segredos:
          // registra só nome/onde pegar; o resumo A–F no grid de
          // projetos continua certo e nenhum valor passa.
          if (rota !== 'segredos' || !/configurada/.test(e.message)) throw e;
          const { configurada, ...semEstado } = novo;
          await chamarJson(ctx.fetchImpl, base + '/api/' + rota,
            { method: 'POST', headers: cab, body: JSON.stringify(semEstado) });
          estadoNaoGravado++;
        }
        criados++;
        continue;
      }
      reaproveitados++;
      const mudanca = atualizar(existente, novo);
      if (mudanca) {
        try {
          await chamarJson(ctx.fetchImpl, base + '/api/' + rota + '/' + existente.id,
            { method: 'PUT', headers: cab, body: JSON.stringify(mudanca) });
          atualizados++;
        } catch { estadoNaoGravado++; }
      }
    }
    ctx.passos.push({ item: 'VFP05: objeto ' + nomeObjeto,
      estado: criados ? 'criado' : 'já existia',
      detalhe: nomeObjeto === 'Segredos'
        ? criados + ' chave(s) A–F registrada(s) só pelo nome/estado, ' +
          reaproveitados + ' já existia(m)' +
          (atualizados ? ', ' + atualizados + ' estado(s) atualizado(s)' : '') +
          (estadoNaoGravado ? ' (' + estadoNaoGravado + ' estado(s) não aceito(s) pela API atual do VFP05; resumo no grid está certo)' : '') +
          '; nenhum valor'
        : (criados ? 'registro criado' : 'registro reaproveitado') +
          (atualizados ? ', atualizado com o que a automação publicou' : '') +
          ' (id_projeto ' + idProjeto + ')' });
  }
  return idProjeto;
}

async function aposentarProjeto(plano, ctx) {
  const base = plano.vfp05Url;
  const cab = { 'Content-Type': 'application/json' };
  const projetos = comoLista(await chamarJson(ctx.fetchImpl, base + '/api/projetos', {}));
  const projeto = projetos.find((p) =>
    limparNome(p.nome).toLowerCase() === plano.nome.toLowerCase());
  if (!projeto) throw new Error('projeto não encontrado no VFP05: ' + plano.nome);
  const campos = {};
  for (const campo of ['nome', 'descritivo', 'banco_de_dados', 'deploy',
    'espacos', 'segredos', 'backups'])
    if (projeto[campo] !== undefined) campos[campo] = projeto[campo];
  await chamarJson(ctx.fetchImpl, base + '/api/projetos/' + projeto.id, {
    method: 'PUT', headers: cab,
    // estado do VFP05 é fechado (ativo/vazio/pausado/concluido):
  // aposentadoria = concluido + status aposentado.
  body: JSON.stringify({ ...campos, estado: 'concluido', status: 'aposentado' }) });
  const deploys = comoLista(await chamarJson(ctx.fetchImpl,
    base + '/api/deploy?id_projeto=' + projeto.id, {}))
    .filter((l) => Number(l.id_projeto) === Number(projeto.id));
  for (const d of deploys)
    await chamarJson(ctx.fetchImpl, base + '/api/deploy/' + d.id, {
      method: 'PUT', headers: cab,
      body: JSON.stringify({ status: 'aposentado' }) }).catch(() => {});
  ctx.passos.push({ item: 'VFP05: aposentadoria', estado: 'aposentado',
    detalhe: '"' + projeto.nome + '" (id ' + projeto.id +
      ') marcado aposentado; banco, repo, Worker e dados mantidos, nada apagado' });
  if (ctx.cloudflare && !ctx.opcoes.semWorker) {
    await ctx.cloudflare.desativarRota(plano.worker);
    ctx.passos.push({ item: 'Worker Cloudflare', estado: 'rota desligada',
      detalhe: plano.worker + ' fora do ar (workers.dev desligado); ' +
        'script e secrets mantidos, reversível' });
  }
  return Number(projeto.id);
}

// ------------------------------------------------------------------
function gerarResumo(plano, resultado) {
  const linhas = [
    '# ' + plano.nome + ' — projeto ' +
      (resultado.aposentado ? 'aposentado' : 'criado completo') +
      (resultado.dryRun ? ' (simulação --dry-run: nada foi criado)' : ''),
    '',
    'Sem cartão de pendências: tudo pelas conexões autorizadas. ' +
      'Nenhum valor de chave neste resumo.',
    '',
    '| Item | Estado | Detalhe |',
    '|---|---|---|',
  ];
  for (const p of resultado.passos)
    linhas.push('| ' + p.item + ' | ' + p.estado + ' | ' +
      String(p.detalhe || '').replace(/\|/g, '/') + ' |');
  if (resultado.erros.length) {
    linhas.push('', '## Erros (a automação não conseguiu concluir)', '');
    for (const e of resultado.erros) linhas.push('- ' + e);
  }
  linhas.push('');
  return linhas.join('\n');
}

async function criarProjeto(opcoes, deps) {
  deps = deps || {};
  const plano = montarPlano(opcoes);
  const ctx = {
    opcoes,
    fetchImpl: deps.fetchImpl || fetch,
    fsImpl: deps.fsImpl || fs,
    sqlImpl: deps.sqlImpl || null,
    env: deps.env || process.env,
    passos: [], erros: [],
  };
  ctx.neonApi = deps.neonApi !== undefined ? deps.neonApi : clienteNeonPadrao(ctx);
  ctx.fonteValores = deps.fonteValores || null;
  ctx.validarChave = deps.validarChave ||
    ((nome, valor) => validarChavePadrao(ctx.fetchImpl, nome, valor));
  ctx.github = deps.github !== undefined ? deps.github : clienteGithubPadrao();
  ctx.cloudflare = deps.cloudflare !== undefined
    ? deps.cloudflare : clienteCloudflarePadrao();

  const resultado = { plano, dryRun: Boolean(opcoes.dryRun),
    aposentado: Boolean(opcoes.aposentar),
    passos: ctx.passos, erros: ctx.erros,
    idProjetoVfp05: null, neon: null, estadosChaves: null,
    repo: null, url: null, resumo: null };

  if (opcoes.dryRun) {
    ctx.passos.push(
      { item: 'Projeto Neon + banco', estado: 'simulado',
        detalhe: 'criaria/localizaria o projeto Neon "' + plano.neonProjeto +
          '" e o banco "' + plano.banco + '" pelo conector autorizado' },
      { item: 'Configurar A–F', estado: 'simulado',
        detalhe: 'preencheria A gerado, B banco novo, C/D/E copiados válidos da configurar padrão (' +
          plano.fontes.join(', ') + '), F padrão; segredos criptografados' },
      { item: 'Pasta local', estado: 'simulado',
        detalhe: 'criaria ' + plano.pasta + ' do template-projeto, serviço ' + plano.worker },
      { item: 'Repo GitHub', estado: 'simulado',
        detalhe: 'criaria/empurraria ' + (plano.repo || '<dono>/' + plano.repoNome) + ' pelo conector' },
      { item: 'Worker Cloudflare', estado: 'simulado',
        detalhe: 'publicaria ' + plano.worker + ' com secrets aplicados sem expor valor' },
      { item: 'VFP05: projeto + 4 objetos', estado: 'simulado',
        detalhe: 'registraria "' + plano.nome + '" e Deploy/Conexao/Espacos/Segredos em ' + plano.vfp05Url },
    );
    resultado.resumo = gerarResumo(plano, resultado);
    return resultado;
  }

  const tentar = async (item, fn) => {
    try { return await fn(); }
    catch (e) {
      ctx.passos.push({ item, estado: 'erro', detalhe: e.message });
      ctx.erros.push(item + ': ' + e.message);
      return null;
    }
  };

  if (opcoes.aposentar) {
    resultado.idProjetoVfp05 = await tentar('Aposentar',
      () => aposentarProjeto(plano, ctx));
    resultado.resumo = gerarResumo(plano, resultado);
    return resultado;
  }

  const neon = await tentar('Projeto Neon + banco', () => passoNeon(plano, ctx));
  if (neon) resultado.neon = { id: neon.id, nome: neon.nome, banco: neon.banco };
  let configurar = null;
  if (neon) {
    configurar = await tentar('Configurar A–F',
      () => passoConfigurar(plano, neon, ctx));
    if (configurar) resultado.estadosChaves = configurar.estados;
  }
  if (!opcoes.semPasta)
    await tentar('Pasta local', async () => passoPasta(plano, ctx));
  if (!opcoes.semGithub && !opcoes.semPasta)
    await tentar('Repo GitHub', () => passoGithub(plano, ctx));
  resultado.repo = plano.repo || null;
  if (!opcoes.semWorker && configurar && !opcoes.semPasta)
    await tentar('Worker Cloudflare', () => passoWorker(plano, configurar, ctx));
  resultado.url = plano.url || null;
  if (!opcoes.semVfp05)
    resultado.idProjetoVfp05 = await tentar('VFP05: projeto + 4 objetos',
      () => passoVfp05(plano, neon, resultado.estadosChaves, ctx));
  resultado.resumo = gerarResumo(plano, resultado);
  return resultado;
}

const AJUDA = [
  'Uso: node ferramentas/criar-projeto.cjs "Nome do Projeto" [opções]',
  '',
  'Projeto novo nasce completo, sem cartão de pendências: um comando',
  'cria/localiza o projeto Neon próprio e o banco, preenche a',
  'configurar A–F (gera o gerável, copia o válido da configurar',
  'padrão), cria a pasta do template + repo GitHub, publica o Worker',
  'no Cloudflare com secrets aplicados sem expor valor e registra',
  'projeto + Deploy/Conexao/Espacos/Segredos no VFP05 — tudo pelas',
  'conexões autorizadas. Idempotente; nenhum valor de chave exibido.',
  '',
  'Opções:',
  '  --dry-run            só mostra o plano, não cria nada',
  '  --aposentar          marca aposentado no VFP05 e desliga a rota, sem apagar nada',
  '  --neon-projeto X     projeto Neon (nome ou id); padrão: slug do nome',
  '  --banco nome         banco no Neon; padrão: slug com _',
  '  --repo dono/repo     repositório GitHub; padrão: <dono>/<NomeDoProjeto>',
  '  --publico            repo público (padrão: privado)',
  '  --pasta caminho      pasta local (padrão: ../<slug> ao lado do framework)',
  '  --descricao "..."    descritivo do projeto no VFP05',
  '  --space slug         Space do Muse do projeto (objeto Espacos)',
  '  --backups caminho    pasta de backup (letra F; padrão: <pasta>/backups)',
  '  --fonte-configurar X projetos fonte da configurar padrão (padrão: motos,vfp)',
  '  --vfp05-url url      API do VFP05 (padrão: ' + VFP05_PADRAO + ')',
  '  --sem-github         não criar/empurrar o repo',
  '  --sem-worker         não publicar o Worker',
  '  --sem-copiar         não copiar C/D/E da configurar padrão',
  '  --sem-vfp05          não registrar no VFP05',
  '  --sem-pasta          não criar a pasta local (implica sem repo/Worker)',
].join('\n');

if (require.main === module) {
  (async () => {
    let opcoes;
    try { opcoes = analisarArgs(process.argv.slice(2)); }
    catch (e) { console.error(e.message + '\n\n' + AJUDA); process.exit(1); }
    if (opcoes.ajuda || !opcoes.nome) { console.log(AJUDA); process.exit(opcoes.ajuda ? 0 : 1); }
    try {
      const r = await criarProjeto(opcoes);
      console.log(r.resumo);
      if (r.erros.length) process.exit(2);
    } catch (e) {
      console.error('Não deu para criar o projeto: ' + e.message);
      process.exit(1);
    }
  })();
}

module.exports = { analisarArgs, slugificar, limparNome, montarPlano,
  nomeRepoPadrao, payloadProjeto, payloadsObjetos, resumoSegredos,
  gerarResumo, criarProjeto, VFP05_PADRAO };
