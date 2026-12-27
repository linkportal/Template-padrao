#!/usr/bin/env node
// replicar-e-preencher — retoma a rodada prometida em 24/12/2026:
//
//   node ferramentas/replicar-e-preencher.cjs [--dry-run]
//
// 1) Replica o lote de informações completadas dos projetos do VFP05
//    (banco do site: vfp05 dentro do projeto Neon kaiross) na cópia
//    (banco vfp05 dentro do projeto Neon vfp): projetos + tabelas
//    deploy/espacos/conexao/segredos. Escrita em lote (uma instrução
//    por tabela), idempotente, sem apagar nada, sem tocar nos
//    Exemplos 01–04, em proj-01/proj-teste-02 nem no Teste
//    Automacao 01 aposentado. Segredos: só chave/onde_pegar/estado —
//    valor_criptografado nunca é lido nem copiado.
// 2) Preenche as configurar vazias dos 20 projetos Neon pelo caminho
//    do criar-projeto.cjs: A) ADMIN_TOKEN gerado quando falta,
//    B) DATABASE_URL do próprio projeto (no vfp corrige o B que
//    apontava para o banco antigo no projeto kaiross), C/E copiados
//    da configurar padrão (motos) só se válidos, D) só se válido
//    (o guardado está inválido: não é copiado), F) pasta padrão.
//    Segredos criptografados AES-256-GCM (api/configurar.cjs).
// 3) Sincroniza o estado real nas duas bases do VFP05:
//    segredos.configurada e o resumo A–F da coluna projetos.segredos.
// 4) Verifica por leitura e imprime só contagens e estados.
//    Nenhum valor de chave é impresso, logado ou salvo em arquivo:
//    valores vivem só em memória e na configurar criptografada.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { CATALOGO, criptografar, descriptografar } = require('../api/configurar.cjs');
const { sqlNeon } = require('../api/neon.cjs');

const RAIZ = path.join(__dirname, '..');
const NAO_TOCAR = [/^Exemplo \d/i, /^proj-01$/i, /^proj-teste-02$/i, /^Teste Automacao 01$/i];
const BANCO_PRINCIPAL = { vfp: 'vfp05', kaiross: 'kaiross' }; // resto: neondb
// Nome do projeto Neon -> nome do registro na tabela projetos do VFP05.
const NOME_VFP05 = { 'hidden-night-06997432': 'motos (antigo)' };

const naoTocar = (nome) => NAO_TOCAR.some((re) => re.test(String(nome || '')));
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// ---------- Neon API pelo conector autorizado (chave no cofre) ----------
function neonApiPadrao(metodo, caminho) {
  const r = spawnSync('python3', [path.join(__dirname, 'neon-conector.py')], {
    input: JSON.stringify({ metodo, caminho }), encoding: 'utf8',
    timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  let saida = null;
  try { saida = JSON.parse(r.stdout); } catch { /* abaixo */ }
  if (!saida) throw new Error('conector Neon não respondeu (código ' + r.status + ')');
  if (saida.status >= 400)
    throw Object.assign(new Error((saida.dados && saida.dados.erro) ||
      ('Neon HTTP ' + saida.status)), { status: saida.status });
  return saida.dados;
}

async function uriDoBanco(api, projeto, bancoNome) {
  const branches = (await api('GET', '/projects/' + projeto.id + '/branches')).branches || [];
  const branch = branches.find((b) => b.primary) || branches[0];
  if (!branch) throw new Error('projeto Neon sem branch: ' + projeto.name);
  const bancos = (await api('GET', '/projects/' + projeto.id + '/branches/' +
    branch.id + '/databases')).databases || [];
  const banco = bancos.find((b) => b.name === bancoNome) || bancos[0];
  if (!banco) throw new Error('projeto Neon sem banco: ' + projeto.name);
  const q = '?branch_id=' + encodeURIComponent(branch.id) +
    '&database_name=' + encodeURIComponent(banco.name) +
    '&role_name=' + encodeURIComponent(banco.owner_name || 'neondb_owner');
  const d = await api('GET', '/projects/' + projeto.id + '/connection_uri' + q);
  if (!d || !d.uri) throw new Error('Neon não devolveu connection string: ' + projeto.name);
  return { uri: d.uri, banco: banco.name, branch: branch.name };
}

// ---------- SQL em lote a partir de linhas ----------
const CAST = { integer: '::int', bigint: '::bigint', boolean: '::boolean',
  numeric: '::numeric', 'double precision': '::float8',
  'timestamp with time zone': '::timestamptz', 'timestamp without time zone': '::timestamp',
  date: '::date', jsonb: '::jsonb', json: '::json', uuid: '::uuid' };
const castDe = (tipo) => CAST[tipo] || '::text';

function valoresSql(linhas, colunas, tipos) {
  const params = [];
  const tuplas = linhas.map((linha) => '(' + colunas.map((c) => {
    params.push(linha[c] === undefined ? null : linha[c]);
    return '$' + params.length + castDe(tipos[c]);
  }).join(', ') + ')');
  return { texto: tuplas.join(', '), params };
}

// UPDATE em lote casando pelas colunas-chave; INSERT em lote do que falta.
// Nunca apaga. colunas sem id/criado_em/atualizado_em.
async function replicarTabela(sql, tabela, linhas, colunas, tipos, chaves) {
  if (!linhas.length) return { atualizadas: 0, inseridas: 0 };
  const cols = colunas.filter((c) => !['id', 'criado_em', 'atualizado_em'].includes(c));
  const iguais = chaves.map((c) => tipos[c] === 'boolean' || CAST[tipos[c]]
    ? `t."${c}" is not distinct from v."${c}"`
    : `coalesce(t."${c}",'') = coalesce(v."${c}",'')`).join(' and ');
  const sets = cols.filter((c) => !chaves.includes(c))
    .map((c) => `"${c}" = v."${c}"`).join(', ');
  let atualizadas = 0, inseridas = 0;
  if (sets) {
    const v = valoresSql(linhas, cols, tipos);
    const r = await sql(`update "${tabela}" t set ${sets} from (values ${v.texto}) ` +
      `v(${cols.map((c) => '"' + c + '"').join(', ')}) where ${iguais} returning t.id`, v.params);
    atualizadas = r.length;
  }
  const v2 = valoresSql(linhas, cols, tipos);
  const r2 = await sql(`insert into "${tabela}" (${cols.map((c) => '"' + c + '"').join(', ')}) ` +
    `select ${cols.map((c) => 'v."' + c + '"').join(', ')} from (values ${v2.texto}) ` +
    `v(${cols.map((c) => '"' + c + '"').join(', ')}) ` +
    `where not exists (select 1 from "${tabela}" t where ${iguais}) returning id`, v2.params);
  inseridas = r2.length;
  return { atualizadas, inseridas };
}

async function colunasDe(sql, tabela) {
  const rows = await sql('select column_name, data_type from information_schema.columns ' +
    "where table_schema='public' and table_name=$1 order by ordinal_position", [tabela]);
  const tipos = {};
  for (const r of rows) tipos[r.column_name] = r.data_type;
  return { nomes: rows.map((r) => r.column_name), tipos };
}

// ---------- 1) replicar fonte -> cópia ----------
async function replicar(ctx) {
  const { sqlFonte, sqlCopia, dryRun, log } = ctx;
  const resultado = {};
  // Cópia antiga: faltam as colunas novas de projetos e os nomes ainda
  // têm o prefixo "Neon: ". Acerta o esquema e os nomes antes do lote
  // (Exemplos/proj-01/proj-teste-02 não têm prefixo: intocados).
  if (!dryRun) {
    await sqlCopia('alter table projetos ' +
      ['banco_de_dados', 'deploy', 'espacos', 'segredos', 'backups', 'estado']
        .map((c) => `add column if not exists "${c}" text`).join(', '), []);
    for (const c of ['nome', 'banco_de_dados', 'deploy', 'espacos', 'estado'])
      await sqlCopia(`create index if not exists "projetos_${c}_idx" on projetos ("${c}")`, []);
    const renomeados = await sqlCopia(
      "update projetos set nome = substring(nome from 7) where nome like 'Neon: %' returning id", []);
    log(`cópia: colunas novas garantidas, ${renomeados.length} nomes sem prefixo Neon:`);
  }
  const projFonte = (await sqlFonte('select * from projetos order by id', []))
    .filter((p) => !naoTocar(p.nome));
  const projCopia = await sqlCopia('select id, nome from projetos', []);
  const colProjF = await colunasDe(sqlFonte, 'projetos');
  const colProjC = await colunasDe(sqlCopia, 'projetos');
  const colsProj = colProjF.nomes.filter((c) => colProjC.nomes.includes(c));
  log(`projetos: fonte ${projFonte.length} replicáveis, cópia ${projCopia.length} registros`);
  if (!dryRun)
    resultado.projetos = await replicarTabela(sqlCopia, 'projetos',
      projFonte, colsProj, colProjC.tipos, ['nome']);
  const copiaDepois = await sqlCopia('select id, nome from projetos', []);
  const idPorNome = new Map(copiaDepois.map((p) => [p.nome, p.id]));
  const nomePorIdFonte = new Map(projFonte.map((p) => [Number(p.id), p.nome]));

  const naturais = {
    deploy: ['id_projeto', 'plataforma', 'url'],
    espacos: ['id_projeto', 'repositorio', 'pasta_local'],
    conexao: ['id_projeto', 'banco_dados', 'projeto_neon'],
    segredos: ['id_projeto', 'chave'],
  };
  for (const [tabela, chaves] of Object.entries(naturais)) {
    const colF = await colunasDe(sqlFonte, tabela);
    const colC = await colunasDe(sqlCopia, tabela);
    // valor_criptografado nunca sai da fonte.
    const cols = colF.nomes.filter((c) => colC.nomes.includes(c) && c !== 'valor_criptografado');
    const linhasFonte = await sqlFonte(
      `select ${cols.map((c) => '"' + c + '"').join(', ')} from "${tabela}" order by id`, []);
    const linhas = [];
    let puladas = 0;
    for (const l of linhasFonte) {
      const nome = nomePorIdFonte.get(Number(l.id_projeto));
      const idCopia = nome && idPorNome.get(nome);
      if (!idCopia) { puladas++; continue; } // Exemplos/teste ou projeto fora do lote
      linhas.push({ ...l, id_projeto: idCopia });
    }
    log(`${tabela}: ${linhas.length} linhas replicáveis (${puladas} de Exemplos/teste ficam de fora)`);
    if (!dryRun)
      resultado[tabela] = await replicarTabela(sqlCopia, tabela, linhas, cols, colC.tipos, chaves);
  }
  return resultado;
}

// ---------- 2) preencher configurar vazias ----------
async function validarChavePadrao(fetchImpl, nome, valor) {
  try {
    if (nome === 'NEON_API_KEY') {
      const r = await fetchImpl('https://console.neon.tech/api/v2/projects?limit=1',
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

async function lerConfigurar(sql) {
  const col = await colunasDe(sql, 'configurar');
  const chave = ['chave', 'nome', 'key', 'item'].find((c) => col.nomes.includes(c));
  const valor = ['valor', 'value', 'conteudo'].find((c) => col.nomes.includes(c));
  if (!chave || !valor) return null;
  const rows = await sql(`select "${chave}" as k, "${valor}" as v from configurar`, []);
  return { chave, valor, mapa: new Map(rows.map((r) => [r.k, r.v])) };
}

async function preencherConfigurar(ctx) {
  const { api, projetosNeon, dryRun, log, validarChave } = ctx;
  const sqlDe = (uri) => (q, p) => ctx.sqlImpl(uri, q, p || []);
  const alvos = projetosNeon.filter((p) => p.name !== 'teste-automacao-01');
  // Fonte padrão C/D/E: configurar do motos (dark-hall), valores só em memória.
  const motos = alvos.find((p) => p.id === 'dark-hall-52346207');
  const fonte = {};
  if (motos) {
    const { uri } = await uriDoBanco(api, motos, 'neondb');
    const cfg = await lerConfigurar(sqlDe(uri));
    if (cfg) for (const nome of ['NEON_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) {
      const bruto = cfg.mapa.get(nome);
      if (bruto) { try { fonte[nome] = await descriptografar({ DATABASE_URL: uri }, bruto); } catch { /* ilegível */ } }
    }
  }
  const fonteValida = {};
  for (const nome of Object.keys(fonte))
    fonteValida[nome] = await validarChave(nome, fonte[nome]);
  log('fonte padrão (motos): ' + ['NEON_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']
    .map((n) => n + '=' + (fonte[n] ? (fonteValida[n] ? 'válida' : 'INVÁLIDA, não copia') : 'ausente')).join(' · '));

  const estados = {}; // nomeVfp05 -> { A..F: bool, dInvalido: bool }
  const vazios = [];
  for (const projeto of alvos) {
    const nomeVfp05 = NOME_VFP05[projeto.id] || projeto.name;
    const bancoAlvo = BANCO_PRINCIPAL[projeto.name] || 'neondb';
    const { uri, banco } = await uriDoBanco(api, projeto, bancoAlvo);
    const sql = sqlDe(uri);
    if (!dryRun)
      await sql('create table if not exists configurar (chave text primary key, valor text, atualizado_em timestamptz default now())', []);
    const cfg = await lerConfigurar(sql);
    if (!cfg) { log(`${projeto.name}: sem tabela configurar reconhecida`); continue; }
    const env = { DATABASE_URL: uri };
    const atuais = {};
    for (const c of CATALOGO) {
      const bruto = cfg.mapa.get(c.nome);
      if (bruto) { try { atuais[c.nome] = await descriptografar(env, bruto); } catch { atuais[c.nome] = null; } }
    }
    // F antigo do vfp chama-se 'Backups': conta como F preenchido.
    const fAntigo = cfg.mapa.get('Backups');
    const finais = { ...atuais };
    const origem = {};
    if (!finais.ADMIN_TOKEN) {
      finais.ADMIN_TOKEN = crypto.randomBytes(32).toString('base64url');
      origem.ADMIN_TOKEN = 'gerado';
    }
    // B: vazio, ou o do vfp que apontava para o banco antigo no kaiross.
    if (!finais.DATABASE_URL || (projeto.name === 'vfp' && finais.DATABASE_URL !== uri)) {
      finais.DATABASE_URL = uri;
      origem.DATABASE_URL = atuais.DATABASE_URL ? 'corrigido p/ projeto vfp' : 'banco deste projeto';
    }
    for (const nome of ['NEON_API_KEY', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) {
      if (!finais[nome] && fonte[nome] && fonteValida[nome]) {
        finais[nome] = fonte[nome];
        origem[nome] = 'copiada válida da fonte';
      }
    }
    if (!finais.PASTA_BACKUP && !fAntigo) {
      finais.PASTA_BACKUP = path.join(RAIZ, '..', slug(projeto.name), 'backups');
      origem.PASTA_BACKUP = 'padrão';
    }
    const gravar = [];
    for (const c of CATALOGO) {
      if (!finais[c.nome]) {
        if (c.nome === 'PASTA_BACKUP' && fAntigo) continue;
        if (!cfg.mapa.has(c.nome)) gravar.push([c.nome, null]);
        vazios.push(`${projeto.name} (${banco}) ${c.letra}) ${c.nome}`);
        continue;
      }
      if (atuais[c.nome] && !origem[c.nome]) continue; // já estava: não mexe
      gravar.push([c.nome, c.segredo ? await criptografar(env, finais[c.nome]) : finais[c.nome]]);
    }
    if (gravar.length && !dryRun) {
      const marcas = gravar.map((_, i) => '($' + (2 * i + 1) + ', $' + (2 * i + 2) + ')');
      try {
        await sql(`insert into configurar ("${cfg.chave}", "${cfg.valor}") values ${marcas.join(', ')} ` +
          `on conflict ("${cfg.chave}") do update set "${cfg.valor}" = excluded."${cfg.valor}"`,
          gravar.flat());
      } catch {
        for (const [nome, guardado] of gravar) {
          if (cfg.mapa.has(nome))
            await sql(`update configurar set "${cfg.valor}" = $2 where "${cfg.chave}" = $1`, [nome, guardado]);
          else
            await sql(`insert into configurar ("${cfg.chave}", "${cfg.valor}") values ($1, $2)`, [nome, guardado]);
        }
      }
    }
    const dPresente = Boolean(finais.CLOUDFLARE_API_TOKEN);
    const dValido = dPresente
      ? (finais.CLOUDFLARE_API_TOKEN === fonte.CLOUDFLARE_API_TOKEN
          ? fonteValida.CLOUDFLARE_API_TOKEN
          : await validarChave('CLOUDFLARE_API_TOKEN', finais.CLOUDFLARE_API_TOKEN))
      : false;
    estados[nomeVfp05] = {
      ADMIN_TOKEN: Boolean(finais.ADMIN_TOKEN),
      DATABASE_URL: Boolean(finais.DATABASE_URL),
      NEON_API_KEY: Boolean(finais.NEON_API_KEY),
      CLOUDFLARE_API_TOKEN: dPresente,
      CLOUDFLARE_ACCOUNT_ID: Boolean(finais.CLOUDFLARE_ACCOUNT_ID),
      PASTA_BACKUP: Boolean(finais.PASTA_BACKUP || fAntigo),
      dInvalido: dPresente && !dValido,
    };
    log(`${projeto.name} (${banco}): ` + CATALOGO.map((c) =>
      `${c.letra} ${estados[nomeVfp05][c.nome] ? 'sim' : 'não'}` +
      (origem[c.nome] ? ` (${origem[c.nome]})` : '')).join(' · ') +
      (estados[nomeVfp05].dInvalido ? ' · D presente mas INVÁLIDO' : ''));
  }
  return { estados, vazios };
}

// ---------- 3) sincronizar estados nas duas bases do VFP05 ----------
function resumoDe(estado) {
  return CATALOGO.map((c) => {
    if (!estado[c.nome]) return c.letra + ' não';
    if (c.nome === 'CLOUDFLARE_API_TOKEN' && estado.dInvalido)
      return c.letra + ' configurada (invalido)';
    return c.letra + ' configurada';
  }).join(' · ');
}

async function sincronizarEstados(sql, estados, dryRun, log, rotulo) {
  const projetos = await sql('select id, nome from projetos', []);
  const linhasSeg = [], linhasProj = [];
  for (const p of projetos) {
    const estado = estados[p.nome];
    if (!estado) continue; // Exemplos/teste/Template: intocados
    linhasProj.push({ nome: p.nome, segredos: resumoDe(estado) });
    for (const c of CATALOGO)
      linhasSeg.push({ id_projeto: Number(p.id), chave: c.nome, configurada: Boolean(estado[c.nome]) });
  }
  log(`${rotulo}: sincronizar estados de ${linhasProj.length} projetos / ${linhasSeg.length} segredos`);
  if (dryRun || !linhasProj.length) return;
  const v = valoresSql(linhasProj, ['nome', 'segredos'], { nome: 'text', segredos: 'text' });
  await sql(`update projetos t set segredos = v.segredos from (values ${v.texto}) v(nome, segredos) where t.nome = v.nome`, v.params);
  const v2 = valoresSql(linhasSeg, ['id_projeto', 'chave', 'configurada'],
    { id_projeto: 'integer', chave: 'text', configurada: 'boolean' });
  await sql(`update segredos t set configurada = v.configurada from (values ${v2.texto}) ` +
    'v(id_projeto, chave, configurada) where t.id_projeto = v.id_projeto and t.chave = v.chave', v2.params);
}

// ---------- verificação por leitura ----------
async function verificar(ctx) {
  const { sqlFonte, sqlCopia, log } = ctx;
  for (const [rotulo, sql] of [['fonte(site)', sqlFonte], ['cópia(vfp)', sqlCopia]]) {
    const partes = [];
    for (const t of ['projetos', 'deploy', 'espacos', 'conexao', 'segredos']) {
      const n = await sql(`select count(*)::int as n from "${t}"`, []);
      partes.push(`${t}=${n[0].n}`);
    }
    const conf = await sql('select count(*)::int as n from segredos where configurada', []);
    const preenchidos = await sql(
      "select count(*)::int as n from projetos where banco_de_dados is not null and banco_de_dados<>'' " +
      "and deploy is not null and deploy<>'' and espacos is not null and espacos<>''", []);
    log(`verificação ${rotulo}: ${partes.join(' ')} segredos.configurada=${conf[0].n} ` +
      `projetos com banco/deploy/espaços=${preenchidos[0].n}`);
  }
}

async function executar(opcoes, deps) {
  deps = deps || {};
  const dryRun = Boolean(opcoes && opcoes.dryRun);
  const log = deps.log || ((s) => console.log(s));
  const api = deps.neonApi || neonApiPadrao;
  const sqlImpl = deps.sqlImpl ||
    ((uri, q, p) => sqlNeon({ DATABASE_URL: uri }, q, p || []));
  const validarChave = deps.validarChave ||
    ((nome, valor) => validarChavePadrao(fetch, nome, valor));

  const projetosNeon = (await api('GET', '/projects?limit=100')).projects || [];
  log(`Neon: ${projetosNeon.length} projetos`);
  const kaiross = projetosNeon.find((p) => p.id === 'small-lake-89211277');
  const vfp = projetosNeon.find((p) => p.id === 'wandering-firefly-35806766');
  if (!kaiross || !vfp) throw new Error('projetos kaiross/vfp não encontrados na conta Neon');
  const fonte = await uriDoBanco(api, kaiross, 'vfp05');
  const copia = await uriDoBanco(api, vfp, 'vfp05');
  const ctx = { api, projetosNeon, dryRun, log, validarChave, sqlImpl,
    sqlFonte: (q, p) => sqlImpl(fonte.uri, q, p || []),
    sqlCopia: (q, p) => sqlImpl(copia.uri, q, p || []) };

  log('== 1) replicar lote fonte -> cópia vfp ==');
  const replicacao = await replicar(ctx);
  if (!dryRun) for (const [t, r] of Object.entries(replicacao))
    log(`  ${t}: ${r.atualizadas} atualizadas, ${r.inseridas} inseridas`);
  log('== 2) preencher configurar vazias (20 projetos) ==');
  const { estados, vazios } = await preencherConfigurar(ctx);
  log('== 3) sincronizar estados A–F nas duas bases ==');
  await sincronizarEstados(ctx.sqlFonte, estados, dryRun, log, 'fonte');
  await sincronizarEstados(ctx.sqlCopia, estados, dryRun, log, 'cópia');
  log('== 4) verificação ==');
  await verificar(ctx);
  if (vazios.length) {
    log('continuam vazios (sem valor válido para copiar):');
    for (const v of vazios) log('  - ' + v);
  } else log('nenhum campo A–F vazio nos 20 projetos');
  return { replicacao, estados, vazios, dryRun };
}

if (require.main === module) {
  executar({ dryRun: process.argv.includes('--dry-run') })
    .then(() => console.log('pronto.'))
    .catch((e) => { console.error('FALHA: ' + e.message); process.exit(1); });
}

module.exports = { executar, replicarTabela, resumoDe, naoTocar, NAO_TOCAR };
