// Backup padrão do framework (padrão Motos03, 27/12/2026) — igual em
// todos os projetos: exporta TODAS as tabelas de dados do Neon do
// projeto, menos configurar/configuracoes/segredos (chaves A–F nunca
// vão no arquivo; recadastrar em Admin → Configurações) e menos
// credenciais (tabela sessoes fora; colunas senha/hash/token/secret
// fora, inclusive dentro de JSONB). Restaurar é upsert pela chave
// primária (id): atualiza quem já existe, insere quem falta e NUNCA
// apaga nada. Diagnose devolve só contagens. A tela avisa quando o
// último backup passou de 7 dias (ou nunca foi feito).
//
// Mesmo código no Node local e no Cloudflare Worker (sem dependências).
// Uma consulta só por ação de leitura (export/diagnose), para não
// estourar o limite de subrequests do Worker.
//
// Uso no projeto:
//   const { criarBackup } = require('./backup.cjs');
//   const backup = criarBackup({ sql: sqlNeon, servico: 'dinka02',
//     versao: CONFIG.versao, caminhoBase: '/api/dinka02/backup',
//     exigirAdmin, auditar,
//     codigo: { repo: 'linkportal/Dinka', branch: 'main' } });
//   // no manipulador: r = await backup.tratar(req, env); if (r) return r;
// Rotas (todas Admin; acesso direto de desenvolvimento vale onde o
// projeto traduz o passe, em produção só token/login de verdade):
//   GET  <base>            -> exportar (compatível com o backup antigo)
//   GET  <base>/export     -> exportar
//   POST <base>/import     -> restaurar { payload } ou o próprio arquivo
//   GET  <base>/diagnose   -> contagens por tabela + estado (7 dias)
//   GET  <base>/estado     -> último backup, vencido?, zip do código
'use strict';

const TABELAS_FORA = ['configurar', 'configuracoes', 'segredos',
  'sessoes', 'sessions'];
const COLUNA_SENSIVEL =
  /(senha|password|passwd|hash|token|secret|segredo|api_?key|private_?key|credencial)/i;
const IDENT = /^[a-z_][a-z0-9_]*$/;
const DIAS_AVISO = 7;
const MARCA_ULTIMO = 'backup_last_export';

function colunaSensivel(nome) { return COLUNA_SENSIVEL.test(String(nome || '')); }

// Remove chaves sensíveis de dentro de objetos/JSONB (ex.: dados.token).
function limparValor(valor) {
  if (Array.isArray(valor)) return valor.map(limparValor);
  if (valor && typeof valor === 'object') {
    const saida = {};
    for (const [k, v] of Object.entries(valor))
      if (!colunaSensivel(k)) saida[k] = limparValor(v);
    return saida;
  }
  return valor;
}

// Estado do aviso de 7 dias a partir da data do último backup.
function estadoVencimento(ultimoBackup, agora) {
  const quando = ultimoBackup ? new Date(ultimoBackup) : null;
  const valido = quando && !Number.isNaN(quando.getTime());
  const dias = valido
    ? Math.floor(((agora || Date.now()) - quando.getTime()) / 86400000)
    : null;
  const vencido = dias === null || dias >= DIAS_AVISO;
  return {
    ultimo_backup: valido ? quando.toISOString() : null,
    dias_sem_backup: dias,
    vencido,
    aviso: vencido
      ? (dias === null
        ? 'Nenhum backup registrado ainda. Baixe o backup do banco e o zip do código e guarde na pasta de backup da sua máquina.'
        : 'Backup vencido: último há ' + dias + ' dia(s) (aviso a partir de ' +
          DIAS_AVISO + ' dias). Baixe um backup novo.')
      : 'Backup em dia (último há ' + dias + ' dia(s)).',
  };
}

// Ordena tabelas com pais (referenciados) antes dos filhos, para a
// restauração respeitar chaves estrangeiras. Ciclo -> ordem alfabética
// no restante (a restauração tenta linha a linha e relata o erro).
function ordenarTabelas(tabelas, dependencias) {
  const restantes = new Set(tabelas);
  const ordem = [];
  let avancou = true;
  while (restantes.size && avancou) {
    avancou = false;
    for (const t of [...restantes].sort()) {
      const pais = (dependencias[t] || []).filter((p) => restantes.has(p));
      if (!pais.length) { ordem.push(t); restantes.delete(t); avancou = true; }
    }
  }
  return ordem.concat([...restantes].sort());
}

function criarBackup(deps) {
  const sql = deps.sql;
  const servico = deps.servico || 'projeto';
  const versao = deps.versao || '';
  const base = (deps.caminhoBase || '/api/backup').replace(/\/+$/, '');
  const fora = new Set(TABELAS_FORA.concat(deps.tabelasFora || []));
  const codigo = deps.codigo || null;

  const erro = (status, msg) => Object.assign(new Error(msg), { status });
  function json(status, corpo) {
    return new Response(JSON.stringify(corpo), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers':
          'Content-Type, Authorization, X-Admin-Token, X-Acesso-Desenvolvimento',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' },
    });
  }
  function zipCodigo() {
    if (!codigo || !codigo.repo) return null;
    const branch = codigo.branch || 'main';
    return { repo: codigo.repo, branch,
      zip_url: 'https://github.com/' + codigo.repo +
        '/archive/refs/heads/' + branch + '.zip' };
  }

  // Catálogo do banco: tabelas, colunas (tipo/identidade/nulável),
  // chave primária e dependências FK. Três consultas fixas.
  async function catalogo(env) {
    const colunasRows = await sql(env,
      `select table_name, column_name, data_type, is_identity,
              identity_generation, is_nullable, column_default,
              ordinal_position
         from information_schema.columns
        where table_schema = 'public'
        order by table_name, ordinal_position`, []);
    const pkRows = await sql(env,
      `select tc.table_name, kcu.column_name, kcu.ordinal_position
         from information_schema.table_constraints tc
         join information_schema.key_column_usage kcu
           on kcu.constraint_name = tc.constraint_name
          and kcu.table_schema = tc.table_schema
        where tc.constraint_type = 'PRIMARY KEY'
          and tc.table_schema = 'public'
        order by tc.table_name, kcu.ordinal_position`, []).catch(() => []);
    const fkRows = await sql(env,
      `select kcu.table_name as tabela, ccu.table_name as referencia
         from information_schema.referential_constraints rc
         join information_schema.key_column_usage kcu
           on kcu.constraint_name = rc.constraint_name
          and kcu.table_schema = rc.constraint_schema
         join information_schema.constraint_column_usage ccu
           on ccu.constraint_name = rc.unique_constraint_name
          and ccu.table_schema = rc.unique_constraint_schema
        where kcu.table_schema = 'public'`, []).catch(() => []);

    const tabelas = {};
    for (const r of colunasRows) {
      if (!IDENT.test(r.table_name) || !IDENT.test(r.column_name)) continue;
      if (!tabelas[r.table_name])
        tabelas[r.table_name] = { nome: r.table_name, colunas: [], pk: [] };
      tabelas[r.table_name].colunas.push({
        nome: r.column_name, tipo: r.data_type,
        identidade: r.is_identity === 'YES',
        identidadeSempre: r.identity_generation === 'ALWAYS',
        anulavel: r.is_nullable === 'YES',
        temPadrao: r.column_default !== null && r.column_default !== undefined,
      });
    }
    for (const r of pkRows)
      if (tabelas[r.table_name]) tabelas[r.table_name].pk.push(r.column_name);
    const dependencias = {};
    for (const r of fkRows) {
      if (r.tabela === r.referencia) continue;
      (dependencias[r.tabela] = dependencias[r.tabela] || new Set())
        .add(r.referencia);
    }
    for (const t of Object.keys(dependencias))
      dependencias[t] = [...dependencias[t]];

    const todas = Object.keys(tabelas);
    const dados = todas.filter((t) => !fora.has(t));
    return { tabelas, todas, dados,
      ordem: ordenarTabelas(dados, dependencias), dependencias };
  }

  const colunasSeguras = (tabela) =>
    tabela.colunas.filter((c) => !colunaSensivel(c.nome));

  async function ultimoBackup(env, cat) {
    // Marca em preferencias (Dinka) ou settings (Motos); senão, a
    // auditoria de backup mais recente. Só leitura, sem segredo.
    try {
      if (cat.tabelas.preferencias) {
        const rows = await sql(env,
          'select valor from preferencias where chave = $1', [MARCA_ULTIMO]);
        const v = rows[0] && rows[0].valor;
        const dados = typeof v === 'string' ? JSON.parse(v) : v;
        if (dados && dados.at) return dados;
      } else if (cat.tabelas.settings) {
        const rows = await sql(env,
          'select value from settings where key = $1', [MARCA_ULTIMO]);
        const v = rows[0] && rows[0].value;
        const dados = typeof v === 'string' ? JSON.parse(v) : v;
        if (dados && dados.at) return dados;
      }
    } catch { /* marca ilegível = sem registro */ }
    try {
      if (cat.tabelas.auditoria) {
        const rows = await sql(env,
          `select criado_em from auditoria
            where acao like 'backup%' order by id desc limit 1`, []);
        if (rows[0] && rows[0].criado_em)
          return { at: new Date(rows[0].criado_em).toISOString() };
      }
    } catch { /* sem auditoria */ }
    return null;
  }

  async function registrarUltimo(env, cat, marca) {
    try {
      if (cat.tabelas.preferencias)
        await sql(env,
          `insert into preferencias (chave, valor, atualizado_em)
           values ($1, $2::jsonb, now())
           on conflict (chave) do update
             set valor = excluded.valor, atualizado_em = now()`,
          [MARCA_ULTIMO, JSON.stringify(marca)]);
      else if (cat.tabelas.settings)
        await sql(env,
          `insert into settings (key, value) values ($1, $2::jsonb)
           on conflict (key) do update set value = excluded.value`,
          [MARCA_ULTIMO, JSON.stringify(marca)]);
    } catch { /* informativo: nunca impede o backup */ }
  }

  async function estado(env) {
    const cat = await catalogo(env);
    const ultimo = await ultimoBackup(env, cat);
    return Object.assign({
      ok: true, servico, versao,
      tabelas_dados: cat.dados.length,
      fora_do_backup: cat.todas.filter((t) => fora.has(t)),
      codigo: zipCodigo(),
    }, estadoVencimento(ultimo && ultimo.at));
  }

  async function diagnosticar(env) {
    const cat = await catalogo(env);
    const partes = cat.ordem.map((t) =>
      "select '" + t + "' as tabela, count(*)::int as n from " + t);
    const rows = partes.length
      ? await sql(env, partes.join(' union all '), []) : [];
    const contagens = {};
    for (const r of rows) contagens[r.tabela] = r.n;
    for (const t of cat.ordem)
      if (contagens[t] === undefined) contagens[t] = 0;
    const ultimo = await ultimoBackup(env, cat);
    return Object.assign({
      ok: true, servico, versao,
      tabelas: cat.ordem.map((t) => ({ tabela: t, registros: contagens[t] })),
      contagens,
      total_tabelas: cat.ordem.length,
      total_registros: Object.values(contagens).reduce((s, n) => s + n, 0),
      fora_do_backup: cat.todas.filter((t) => fora.has(t)),
      codigo: zipCodigo(),
    }, estadoVencimento(ultimo && ultimo.at));
  }

  async function exportar(env) {
    const cat = await catalogo(env);
    const partes = cat.ordem.map((nome) => {
      const tabela = cat.tabelas[nome];
      const cols = colunasSeguras(tabela).map((c) => c.nome);
      const ordem = tabela.pk.length
        ? ' order by ' + tabela.pk.map((c) => 'linha.' + c).join(', ') : '';
      return "select '" + nome + "' as tabela, coalesce(json_agg(" +
        'to_jsonb(linha)' + ordem + "), '[]'::json) as linhas from " +
        '(select ' + cols.join(', ') + ' from ' + nome + ') linha';
    });
    const rows = partes.length
      ? await sql(env, partes.join(' union all '), []) : [];
    const tabelas = {};
    const contagens = {};
    for (const nome of cat.ordem) { tabelas[nome] = []; contagens[nome] = 0; }
    for (const r of rows) {
      const linhas = (r.linhas || []).map(limparValor);
      tabelas[r.tabela] = linhas;
      contagens[r.tabela] = linhas.length;
    }
    const total = Object.values(contagens).reduce((s, n) => s + n, 0);
    const geradoEm = new Date().toISOString();
    const payload = {
      app: servico + '-backup', formato: 'framework-renato-backup',
      version: 1, servico, versao_sistema: versao,
      gerado_em: geradoEm, created_at: geradoEm,
      origem: 'Neon do projeto ' + servico + ' (banco atual do site)',
      fora_do_arquivo: [
        'configurar/configuracoes/segredos (chaves A–F: recadastrar em Admin → Configurações)',
        'sessoes e colunas de credencial (senha/hash/token): usuário restaurado entra redefinindo a senha',
      ],
      contagens, total_tabelas: cat.ordem.length, total_registros: total,
      tabelas,
    };
    await registrarUltimo(env, cat,
      { at: geradoEm, rows: total, tables: cat.ordem.length });
    if (deps.auditar)
      await deps.auditar(env, 'backup.gerar',
        'tabelas=' + cat.ordem.length + ' registros=' + total)
        .catch(() => {});
    return payload;
  }

  // Linhas do arquivo: aceita {tabelas}, {tables} (Motos03) ou as
  // tabelas na raiz (backup antigo do Dinka02, 6 tabelas).
  function tabelasDoArquivo(payload) {
    if (!payload || typeof payload !== 'object') return null;
    if (payload.tabelas && typeof payload.tabelas === 'object')
      return payload.tabelas;
    if (payload.tables && typeof payload.tables === 'object')
      return payload.tables;
    const raiz = {};
    for (const [k, v] of Object.entries(payload))
      if (Array.isArray(v) && IDENT.test(k)) raiz[k] = v;
    return Object.keys(raiz).length ? raiz : null;
  }

  async function importar(env, payloadBruto) {
    const entrada = tabelasDoArquivo(
      payloadBruto && payloadBruto.payload ? payloadBruto.payload
        : payloadBruto);
    if (!entrada)
      throw erro(400, 'Arquivo inválido: não parece um backup gerado ' +
        'por este sistema (sem tabelas). Nada foi alterado.');
    const cat = await catalogo(env);
    const resultados = {};
    const ignoradas = [];
    for (const nome of Object.keys(entrada))
      if (!cat.dados.includes(nome)) ignoradas.push(nome);

    for (const nome of cat.ordem) {
      const linhasBrutas = entrada[nome];
      if (!Array.isArray(linhasBrutas) || !linhasBrutas.length) continue;
      const tabela = cat.tabelas[nome];
      const seguras = new Map(colunasSeguras(tabela).map((c) => [c.nome, c]));
      // Coluna de credencial NOT NULL sem padrão (usuarios.senha_hash):
      // entra marcador inválido só na inserção; no upsert de quem já
      // existe a credencial atual não é tocada (não está na lista).
      const marcador = tabela.colunas.filter((c) =>
        colunaSensivel(c.nome) && !c.anulavel && !c.temPadrao &&
        ['text', 'character varying', 'character'].includes(c.tipo));
      const linhas = linhasBrutas.map((linha) => {
        const limpa = {};
        for (const [k, v] of Object.entries(limparValor(linha) || {}))
          if (seguras.has(k)) limpa[k] = v;
        for (const c of marcador)
          limpa[c.nome] = '!restaurado-sem-credencial!';
        return limpa;
      }).filter((l) => Object.keys(l).length);
      if (!linhas.length) {
        resultados[nome] = { restaurados: 0, erros: 0,
          erro: 'nenhuma coluna conhecida nas linhas do arquivo' };
        continue;
      }
      // Agrupa por conjunto de colunas: coluna ausente usa o padrão
      // do banco em vez de virar NULL.
      const grupos = new Map();
      for (const linha of linhas) {
        const cols = Object.keys(linha).sort();
        const chave = cols.join(',');
        if (!grupos.has(chave)) grupos.set(chave, { cols, linhas: [] });
        grupos.get(chave).linhas.push(linha);
      }
      let restaurados = 0;
      const erros = [];
      for (const grupo of grupos.values()) {
        const cols = grupo.cols;
        const identidadeSempre = cols.some((c) => {
          const col = tabela.colunas.find((x) => x.nome === c);
          return col && col.identidadeSempre;
        });
        const pk = tabela.pk.filter((c) => cols.includes(c));
        const atualizaveis = cols.filter((c) => !tabela.pk.includes(c) &&
          !marcador.some((m) => m.nome === c));
        const conflito = pk.length === tabela.pk.length && pk.length
          ? ' on conflict (' + pk.join(', ') + ')' +
            (atualizaveis.length
              ? ' do update set ' + atualizaveis
                  .map((c) => c + ' = excluded.' + c).join(', ')
              : ' do nothing')
          : '';
        const montar = (quantas) =>
          'insert into ' + nome + ' (' + cols.join(', ') + ')' +
          (identidadeSempre ? ' overriding system value' : '') +
          ' select ' + cols.join(', ') +
          ' from jsonb_populate_recordset(null::' + nome + ', $1::jsonb)' +
          conflito;
        try {
          await sql(env, montar(grupo.linhas.length),
            [JSON.stringify(grupo.linhas)]);
          restaurados += grupo.linhas.length;
        } catch (eLote) {
          // Lote falhou (ex.: unique de outra coluna): tenta linha a
          // linha, restaura o que der e relata o resto. Nada apaga.
          for (const linha of grupo.linhas) {
            try {
              await sql(env, montar(1), [JSON.stringify([linha])]);
              restaurados++;
            } catch (e) {
              if (erros.length < 3)
                erros.push(String(e.message || e).slice(0, 200));
            }
          }
          if (!restaurados && !erros.length)
            erros.push(String(eLote.message || eLote).slice(0, 200));
        }
      }
      // Sequência de identidade acompanha o maior id restaurado,
      // senão o próximo cadastro colide com id que veio do backup.
      const colId = tabela.colunas.find((c) =>
        c.nome === 'id' && (c.identidade || c.temPadrao));
      if (colId && restaurados)
        await sql(env,
          "select setval(pg_get_serial_sequence('" + nome + "', 'id'), " +
          'coalesce((select max(id) from ' + nome + '), 1), true)', [])
          .catch(() => {});
      resultados[nome] = { restaurados,
        erros: linhas.length - restaurados,
        ...(erros.length ? { exemplos_erro: erros } : {}) };
    }
    const totalRestaurados = Object.values(resultados)
      .reduce((s, r) => s + (r.restaurados || 0), 0);
    if (deps.auditar)
      await deps.auditar(env, 'backup.restaurar',
        'registros=' + totalRestaurados + ' tabelas=' +
        Object.keys(resultados).length).catch(() => {});
    return { ok: true, resultados, ignoradas,
      total_restaurados: totalRestaurados,
      aviso: 'Restauração por id (upsert): nada foi apagado. ' +
        'Chaves A–F e senhas não vêm no arquivo: recadastre em ' +
        'Admin → Configurações e redefina senhas de usuários restaurados.' };
  }

  async function tratar(req, env) {
    const caminho = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
    if (caminho !== base && !caminho.startsWith(base + '/')) return null;
    try {
      if (req.method === 'OPTIONS') return json(204, {});
      if (deps.exigirAdmin) await deps.exigirAdmin(req, env);
      if (req.method === 'GET' &&
          (caminho === base || caminho === base + '/export'))
        return json(200, await exportar(env));
      if (req.method === 'GET' && caminho === base + '/diagnose')
        return json(200, await diagnosticar(env));
      if (req.method === 'GET' && caminho === base + '/estado')
        return json(200, await estado(env));
      if (req.method === 'POST' && caminho === base + '/import') {
        const corpo = await req.json().catch(() => null);
        if (!corpo) throw erro(400, 'Corpo inválido: envie o arquivo ' +
          'de backup em JSON. Nada foi alterado.');
        return json(200, await importar(env, corpo));
      }
      return json(404, { erro: 'Rota de backup não encontrada: ' + caminho +
        ' (use GET ' + base + '/export, GET ' + base +
        '/diagnose, POST ' + base + '/import)' });
    } catch (e) {
      return json(e.status || 500, { erro: e.message || 'Erro interno' });
    }
  }

  return { tratar, exportar, importar, diagnosticar, estado, catalogo };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { criarBackup, estadoVencimento, ordenarTabelas,
    limparValor, colunaSensivel, TABELAS_FORA, DIAS_AVISO, MARCA_ULTIMO };
}
