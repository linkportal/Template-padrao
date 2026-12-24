#!/usr/bin/env node
// criar-projeto — automação de projeto novo no padrão Renato.
//
// Ao iniciar um projeto novo, um comando só coleta/cria tudo que se
// repete, sem o Renato caçar informação em cada plataforma:
//
//   node ferramentas/criar-projeto.cjs "Meu Projeto" \
//     [--dry-run] [--neon-projeto nome-ou-id] [--repo dono/repo] \
//     [--pasta caminho] [--url https://...] [--descricao "..."] \
//     [--plataforma cloudflare-worker] [--space slug-do-space] \
//     [--banco neondb] [--backups caminho] [--vfp05-url https://...] \
//     [--sem-vfp05] [--sem-pasta] [--cartao caminho]
//
// O que ele faz (tudo idempotente: rodar de novo não duplica):
//   1. Neon: um projeto Neon só para este projeto. Com NEON_API_KEY no
//      ambiente, usa o projeto existente (por --neon-projeto ou pelo
//      nome) ou cria um novo pela API. Sem a chave, usa o nome dado em
//      --neon-projeto como referência e deixa a criação como pendência
//      no cartão — nunca inventa nem pede a chave no chat.
//   2. Tabela `configurar` A–F vazia no banco do projeto (quando há
//      como conectar: connection string devolvida pela API do Neon ou
//      DATABASE_URL no ambiente, usada só em memória).
//   3. VFP05: registra o projeto já com uma informação por coluna na
//      tabela projetos (nome limpo, banco_de_dados, deploy, espacos,
//      segredos = resumo A-F sem valores, backups, estado) e os 4
//      objetos de estrutura — Deploy,
//      Conexao, Espacos e Segredos (6 linhas A–F, só nome e "onde
//      pegar", configurada=false) — pela API pública do VFP05,
//      ligados por id_projeto. Se já existir, reaproveita.
//   4. Pasta local a partir de template-projeto/ (site simples +
//      Admin de Configurações), com nome do serviço já trocado.
//   5. CARTAO-PROJETO.md na pasta (e impresso na tela): o que foi
//      criado, o que ficou pendente e as chaves A–F que o Renato
//      preenche na tela do Admin, uma por vez, com "Onde pegar".
//
// Regras de segredo: nenhum valor de chave é impresso, gravado no
// cartão ou devolvido no resultado. A connection string que a API do
// Neon devolve ao criar o projeto fica só em memória, para criar a
// tabela configurar; o Renato cola a dele na letra B do Admin.
// --dry-run não toca em nada: só mostra o plano e o cartão.
'use strict';
const fs = require('fs');
const path = require('path');
const { CATALOGO } = require('../api/configurar.cjs');
const { sqlNeon } = require('../api/neon.cjs');
const Deploy = require('../objetos/Deploy.cjs');
const Conexao = require('../objetos/Conexao.cjs');
const Espacos = require('../objetos/Espacos.cjs');
const Segredos = require('../objetos/Segredos.cjs');

const VFP05_PADRAO = 'https://vfp05.linkportal.workers.dev';
const NEON_API = 'https://console.neon.tech/api/v2';
const RAIZ_FRAMEWORK = path.join(__dirname, '..');

function slugificar(nome) {
  return String(nome || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function analisarArgs(argv) {
  const opcoes = { dryRun: false, semVfp05: false, semPasta: false };
  const comValor = {
    '--neon-projeto': 'neonProjeto', '--repo': 'repo', '--pasta': 'pasta',
    '--url': 'url', '--descricao': 'descricao', '--plataforma': 'plataforma',
    '--space': 'space', '--banco': 'banco', '--branch': 'branch',
    '--backups': 'backups', '--backup': 'backups',
    '--vfp05-url': 'vfp05Url', '--cartao': 'cartao',
  };
  const nomes = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') opcoes.dryRun = true;
    else if (a === '--sem-vfp05') opcoes.semVfp05 = true;
    else if (a === '--sem-pasta') opcoes.semPasta = true;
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
    neonProjetoInformado: Boolean((opcoes.neonProjeto || '').trim()),
    banco: (opcoes.banco || 'neondb').trim(),
    branch: (opcoes.branch || '').trim(),
    repo,
    pasta,
    url,
    plataforma: (opcoes.plataforma || (url ? 'cloudflare-worker' : 'nenhum')).trim(),
    space: (opcoes.space || '').trim(),
    backups: (opcoes.backups || '').trim() || path.join(pasta, 'backups'),
    worker: slug.endsWith('-api') ? slug : slug + '-api',
    vfp05Url: (opcoes.vfp05Url || VFP05_PADRAO).replace(/\/+$/, ''),
  };
}

// Payloads dos 4 objetos (validados pelas definições de objetos/*.cjs).
function payloadsObjetos(plano, idProjeto, neon) {
  const projetoNeon = neon && neon.id && neon.nome && neon.id !== neon.nome
    ? neon.nome + ' (' + neon.id + ')' : (neon && (neon.nome || neon.id)) || plano.neonProjeto;
  const deploy = {
    id_projeto: idProjeto, plataforma: plano.plataforma,
    ...(plano.url ? { url: plano.url, health_url: plano.url.replace(/\/+$/, '') + '/api/health' } : {}),
    comando_publicar: 'botão Aplicar nas plataformas + publicar o Worker ' + plano.worker,
    status: plano.url ? 'ativo' : 'vazio',
    observacao: plano.url ? 'Registrado na criação do projeto.' : 'Ainda sem site no ar; preencher a url ao publicar.',
  };
  const conexao = {
    id_projeto: idProjeto, provedor: 'neon-postgres',
    projeto_neon: projetoNeon, banco_dados: (neon && neon.banco) || plano.banco,
    ...(plano.branch || (neon && neon.branch) ? { branch: plano.branch || neon.branch } : {}),
    timeout_ms: 10000,
    observacao: 'Um projeto Neon só deste projeto, com a tabela configurar A–F. A connection string é segredo (letra B), não mora aqui.',
  };
  const espacos = {
    id_projeto: idProjeto, branch: 'main',
    ...(plano.repo ? { repositorio: plano.repo } : {}),
    pasta_local: plano.pasta,
    ...(plano.space ? { space: plano.space } : {}),
    pasta_backup: plano.backups,
    observacao: 'Pasta criada a partir de template-projeto do framework-renato.',
  };
  const segredos = CATALOGO.map((c) => ({
    id_projeto: idProjeto, chave: c.nome,
    onde_pegar: c.ondePegar + (c.link ? ' — ' + c.link : ''),
  }));
  // Valida com as regras dos próprios objetos (erro claro se algo fugir).
  Deploy.validar(deploy, false);
  Conexao.validar(conexao, false);
  Espacos.validar(espacos, false);
  segredos.forEach((s) => Segredos.validar(s, false));
  return { deploy, conexao, espacos, segredos };
}

// Registro na tabela projetos do VFP05: uma informação por coluna,
// para o grid ordenar clicando no cabeçalho. segredos é só o resumo
// A-F configurada/não — nenhum valor entra aqui.
function payloadProjeto(plano, neon) {
  const estado = plano.url ? 'ativo' : 'vazio';
  return {
    nome: plano.nome,
    descritivo: plano.descricao,
    status: estado,
    banco_de_dados: (neon && neon.nome) || plano.neonProjeto,
    deploy: plano.url ||
      (plano.plataforma && plano.plataforma !== 'nenhum' ? plano.plataforma : ''),
    espacos: plano.repo || plano.pasta || plano.space || '',
    segredos: CATALOGO.map((c) => c.letra + ' não').join(' · '),
    backups: plano.backups,
    estado,
  };
}

function gerarCartao(plano, resultado) {
  const passos = (resultado && resultado.passos) || [];
  const pendencias = (resultado && resultado.pendencias) || [];
  const linhas = [
    '# Cartão do projeto — ' + plano.nome,
    '',
    'Criado pela automação de projeto novo do framework-renato' +
      (resultado && resultado.dryRun ? ' (**simulação --dry-run: nada foi criado ainda**)' : '') + '.',
    'Este cartão não tem nenhum valor de chave — só nomes, lugares e o que falta.',
    '',
    '## O que foi coletado/criado automaticamente',
    '',
    '| Item | Estado | Detalhe |',
    '|---|---|---|',
  ];
  for (const p of passos)
    linhas.push('| ' + p.item + ' | ' + p.estado + ' | ' + String(p.detalhe || '').replace(/\|/g, '/') + ' |');
  linhas.push(
    '',
    '## Os 4 objetos de estrutura (VFP05)',
    '',
    '- **Deploy** — plataforma `' + plano.plataforma + '`' +
      (plano.url ? ', ' + plano.url : ' (sem url ainda)') + ', Worker `' + plano.worker + '`.',
    '- **Conexao** — projeto Neon `' + plano.neonProjeto + '`, banco `' + plano.banco + '` (um projeto Neon só deste projeto).',
    '- **Espacos** — pasta `' + plano.pasta + '`' +
      (plano.repo ? ', repo `' + plano.repo + '`' : ', sem repo ainda') +
      (plano.space ? ', Space `' + plano.space + '`' : '') + '.',
    '- **Segredos** — as 6 chaves A–F registradas só pelo nome, todas “não configurada” até você preencher.',
    '- **Grid de projetos (VFP05)** — o registro já nasce com uma informação por coluna:',
    '  nome `' + plano.nome + '`, banco de dados `' + plano.neonProjeto + '`, deploy ' +
      (plano.url ? '`' + plano.url + '`' : '(sem site ainda)') + ', espaços `' +
      (plano.repo || plano.pasta) + '`, segredos (resumo A–F), backups `' + plano.backups +
      '`, estado `' + (plano.url ? 'ativo' : 'vazio') + '`.',
    '',
    '## O que você preenche (Admin de Configurações, uma chave por vez)',
    '',
    'Abra o Admin do projeto (`/admin`), cole cada chave na caixa dela e clique no Salvar dela.',
    'A tela mostra só “configurada / não configurada” — o valor nunca aparece de volta e nunca vai para o chat.',
    '',
    '| Letra | Chave | O que é | Onde pegar |',
    '|---|---|---|---|',
  );
  for (const c of CATALOGO)
    linhas.push('| ' + c.letra + ' | `' + c.nome + '` | ' + c.rotulo + ' | ' +
      c.ondePegar + (c.link ? ' (' + c.link + ')' : '') + ' |');
  linhas.push(
    '',
    'Depois de salvar A, B, D e E, clique em **Aplicar nas plataformas** no fim da tela:',
    'o sistema grava `DATABASE_URL` e `ADMIN_TOKEN` como segredos do Worker no Cloudflare sozinho.',
  );
  if (pendencias.length) {
    linhas.push('', '## Pendências', '');
    for (const p of pendencias) linhas.push('- [ ] ' + p);
  }
  linhas.push(
    '',
    '## Próximos passos',
    '',
    '1. Preencher as chaves A–F acima, uma por vez.',
    '2. Rodar local: `node api/servidor.cjs` na pasta do projeto e abrir `http://localhost:3400/admin`.',
    '3. Aplicar nas plataformas e publicar o Worker `' + plano.worker + '`.',
    '4. Rodar este comando de novo quando quiser conferir: ele não duplica nada.',
    '',
  );
  return linhas.join('\n');
}

async function chamarJson(fetchImpl, url, opcoes) {
  const r = await fetchImpl(url, opcoes);
  const dados = await r.json().catch(() => null);
  if (!r.ok) {
    const msg = (dados && (dados.erro || dados.error || dados.message)) || ('HTTP ' + r.status);
    throw new Error(msg + ' (' + url.split('?')[0] + ')');
  }
  return dados;
}
const comoLista = (dados) => Array.isArray(dados) ? dados
  : (dados && (dados.linhas || dados.dados || dados.items)) || [];
const comoRegistro = (dados) => Array.isArray(dados) ? dados[0]
  : (dados && (dados.linha || dados.registro || dados.dados)) || dados;

// --- Neon: projeto existente ou novo, sem expor a connection string ---
async function passoNeon(plano, ctx) {
  const { fetchImpl, env, passos, pendencias } = ctx;
  const chave = env.NEON_API_KEY;
  if (!chave) {
    passos.push({ item: 'Projeto Neon', estado: 'pendente',
      detalhe: plano.neonProjetoInformado
        ? 'usando "' + plano.neonProjeto + '" como referência (sem NEON_API_KEY no ambiente para conferir/criar)'
        : 'sem NEON_API_KEY no ambiente: criar o projeto Neon "' + plano.neonProjeto + '" ou informar --neon-projeto' });
    pendencias.push(plano.neonProjetoInformado
      ? 'Conferir no Neon se o projeto "' + plano.neonProjeto + '" existe (um projeto Neon só deste projeto) e pegar a connection string dele para a letra B.'
      : 'Criar no Neon um projeto só para este projeto (nome sugerido: "' + plano.neonProjeto + '") — ou salvar a NEON_API_KEY (letra C) de um projeto existente e rodar de novo, que a automação cria.');
    return { nome: plano.neonProjeto, banco: plano.banco, connectionString: env.DATABASE_URL || null };
  }
  const cab = { Authorization: 'Bearer ' + chave, 'Content-Type': 'application/json', Accept: 'application/json' };
  const lista = await chamarJson(fetchImpl, NEON_API + '/projects', { headers: cab });
  const projetos = lista.projects || comoLista(lista);
  let projeto = projetos.find((p) => p.id === plano.neonProjeto) ||
    projetos.find((p) => String(p.name || '').toLowerCase() === plano.neonProjeto.toLowerCase()) ||
    projetos.find((p) => slugificar(p.name) === slugificar(plano.neonProjeto));
  let connectionString = env.DATABASE_URL || null;
  let banco = plano.banco;
  let branch = plano.branch;
  if (projeto) {
    passos.push({ item: 'Projeto Neon', estado: 'já existia',
      detalhe: '"' + projeto.name + '" (' + projeto.id + ') reaproveitado, nada duplicado' });
  } else {
    const criado = await chamarJson(fetchImpl, NEON_API + '/projects', {
      method: 'POST', headers: cab,
      body: JSON.stringify({ project: { name: plano.neonProjeto } }),
    });
    projeto = criado.project || {};
    const uris = criado.connection_uris || [];
    if (uris.length && uris[0].connection_uri) connectionString = uris[0].connection_uri; // só em memória
    const bancos = criado.databases || [];
    if (bancos.length && bancos[0].name) banco = bancos[0].name;
    if (criado.branch && criado.branch.name) branch = criado.branch.name;
    passos.push({ item: 'Projeto Neon', estado: 'criado',
      detalhe: '"' + (projeto.name || plano.neonProjeto) + '"' + (projeto.id ? ' (' + projeto.id + ')' : '') + ', banco ' + banco });
  }
  if (!connectionString && projeto.id) {
    // Projeto existente: pede a connection string só para criar a
    // configurar; ela não é impressa nem gravada em lugar nenhum.
    try {
      const q = '?database_name=' + encodeURIComponent(banco) + '&role_name=neondb_owner&pooled=true';
      const dados = await chamarJson(fetchImpl,
        NEON_API + '/projects/' + encodeURIComponent(projeto.id) + '/connection_uri' + q, { headers: cab });
      if (dados && dados.uri) connectionString = dados.uri;
    } catch { /* sem conexão agora: a configurar vira pendência */ }
  }
  return { id: projeto.id, nome: projeto.name || plano.neonProjeto, banco, branch, connectionString };
}

// --- Tabela configurar A–F vazia no banco do projeto ---
async function passoConfigurar(plano, neon, ctx) {
  const { passos, pendencias, sqlImpl } = ctx;
  if (!neon.connectionString) {
    passos.push({ item: 'Tabela configurar A–F', estado: 'pendente',
      detalhe: 'sem como conectar no banco agora; ela é criada na primeira gravação do Admin, ou rode de novo com NEON_API_KEY/DATABASE_URL no ambiente' });
    pendencias.push('Tabela configurar: preencher a letra B no Admin (a tabela A–F é criada sozinha na primeira gravação) ou rodar a automação de novo com a NEON_API_KEY no ambiente.');
    return;
  }
  const sql = sqlImpl
    ? (query, params) => sqlImpl(neon.connectionString, query, params)
    : (query, params) => sqlNeon({ DATABASE_URL: neon.connectionString }, query, params);
  await sql('create table if not exists configurar (chave text primary key, valor text, atualizado_em timestamptz default now())', []);
  const colunas = await sql(
    "select column_name from information_schema.columns where table_schema='public' and table_name='configurar'", []);
  const nomes = colunas.map((r) => r.column_name);
  const colChave = ['chave', 'nome', 'key', 'item'].find((c) => nomes.includes(c)) || 'chave';
  const colValor = ['valor', 'value', 'conteudo'].find((c) => nomes.includes(c)) || 'valor';
  for (const c of CATALOGO)
    await sql('insert into configurar (' + colChave + ', ' + colValor + ') values ($1, null) ' +
      'on conflict (' + colChave + ') do nothing', [c.nome]);
  passos.push({ item: 'Tabela configurar A–F', estado: 'criada/conferida',
    detalhe: '6 linhas A–F vazias no banco ' + (neon.banco || plano.banco) + ' (valores existentes não foram tocados)' });
}

// --- VFP05: projeto + Deploy/Conexao/Espacos/Segredos, idempotente ---
async function passoVfp05(plano, neon, ctx) {
  const { fetchImpl, passos, pendencias } = ctx;
  const base = plano.vfp05Url;
  const cab = { 'Content-Type': 'application/json' };
  const projetos = comoLista(await chamarJson(fetchImpl, base + '/api/projetos', {}));
  let projeto = projetos.find((p) =>
    limparNome(p.nome).toLowerCase() === plano.nome.toLowerCase());
  const registro = payloadProjeto(plano, neon);
  if (projeto) {
    // Já existia: só preenche coluna vazia (e limpa o prefixo "Neon: "
    // do nome); o que o Renato editou na mão no grid fica como está.
    const mesclado = { ...registro };
    for (const campo of Object.keys(registro))
      if (campo !== 'nome' && String(projeto[campo] || '').trim())
        mesclado[campo] = projeto[campo];
    // Registro antigo sem estado: o status dele é o estado (não rebaixa).
    if (!String(projeto.estado || '').trim() && String(projeto.status || '').trim())
      mesclado.estado = projeto.status;
    const mudou = Object.keys(registro).some((campo) =>
      String(projeto[campo] || '') !== String(mesclado[campo] || ''));
    if (mudou) {
      projeto = comoRegistro(await chamarJson(fetchImpl,
        base + '/api/projetos/' + projeto.id, {
          method: 'PUT', headers: cab, body: JSON.stringify(mesclado),
        }));
    }
    passos.push({ item: 'VFP05: projeto', estado: 'já existia',
      detalhe: '"' + projeto.nome + '" (id ' + projeto.id + ') reaproveitado' +
        (mudou ? ', colunas vazias preenchidas (uma informação por coluna)' : '') });
  } else {
    projeto = comoRegistro(await chamarJson(fetchImpl, base + '/api/projetos', {
      method: 'POST', headers: cab, body: JSON.stringify(registro),
    }));
    passos.push({ item: 'VFP05: projeto', estado: 'criado',
      detalhe: '"' + plano.nome + '" (id ' + projeto.id + '), já com nome limpo, ' +
        'banco_de_dados, deploy, espacos, segredos (resumo A-F), backups e estado' });
  }
  const idProjeto = Number(projeto.id);
  if (!Number.isInteger(idProjeto) || idProjeto <= 0)
    throw new Error('VFP05 não devolveu o id do projeto');
  const payloads = payloadsObjetos(plano, idProjeto, neon);
  const rotas = [
    ['Deploy', 'deploy', [payloads.deploy],
      (linha, novo) => linha.plataforma === novo.plataforma && (linha.url || '') === (novo.url || '')],
    ['Conexao', 'conexao', [payloads.conexao],
      (linha, novo) => (linha.projeto_neon || '') === novo.projeto_neon &&
        (linha.banco_dados || '') === novo.banco_dados],
    ['Espacos', 'espacos', [payloads.espacos],
      (linha, novo) => (novo.repositorio && linha.repositorio === novo.repositorio) ||
        (novo.pasta_local && linha.pasta_local === novo.pasta_local)],
    ['Segredos', 'segredos', payloads.segredos,
      (linha, novo) => linha.chave === novo.chave],
  ];
  for (const [nomeObjeto, rota, novos, mesmo] of rotas) {
    const existentes = comoLista(await chamarJson(fetchImpl,
      base + '/api/' + rota + '?id_projeto=' + idProjeto, {}))
      .filter((l) => Number(l.id_projeto) === idProjeto);
    let criados = 0, reaproveitados = 0;
    for (const novo of novos) {
      if (existentes.some((l) => mesmo(l, novo))) { reaproveitados++; continue; }
      await chamarJson(fetchImpl, base + '/api/' + rota, {
        method: 'POST', headers: cab, body: JSON.stringify(novo),
      });
      criados++;
    }
    passos.push({ item: 'VFP05: objeto ' + nomeObjeto,
      estado: criados ? 'criado' : 'já existia',
      detalhe: nomeObjeto === 'Segredos'
        ? criados + ' chave(s) A–F registrada(s) só pelo nome, ' + reaproveitados + ' já existia(m); nenhum valor'
        : (criados ? 'registro criado' : 'registro reaproveitado, nada duplicado') +
          ' (id_projeto ' + idProjeto + ')' });
  }
  return idProjeto;
}

// --- Pasta local a partir do template-projeto ---
function passoPasta(plano, ctx) {
  const { fsImpl, passos } = ctx;
  const template = path.join(RAIZ_FRAMEWORK, 'template-projeto');
  if (fsImpl.existsSync(plano.pasta) &&
      fsImpl.readdirSync(plano.pasta).length) {
    passos.push({ item: 'Pasta local', estado: 'já existia',
      detalhe: plano.pasta + ' mantida como está (nada sobrescrito)' });
    return false;
  }
  fsImpl.cpSync(template, plano.pasta, { recursive: true });
  // Nome do serviço e título já com o nome do projeto; requires do
  // servidor apontando de volta para a api/ deste framework.
  const servidor = path.join(plano.pasta, 'api', 'servidor.cjs');
  let codigo = fsImpl.readFileSync(servidor, 'utf8')
    .replace(/meu-projeto-api/g, plano.worker);
  const relApi = path.relative(path.join(plano.pasta, 'api'),
    path.join(RAIZ_FRAMEWORK, 'api')).split(path.sep).join('/');
  codigo = codigo.replace(/\.\.\/\.\.\/api\//g, (relApi.startsWith('.') ? relApi : './' + relApi) + '/');
  fsImpl.writeFileSync(servidor, codigo);
  const indice = path.join(plano.pasta, 'public', 'index.html');
  if (fsImpl.existsSync(indice))
    fsImpl.writeFileSync(indice, fsImpl.readFileSync(indice, 'utf8').replace(/Meu projeto/g, plano.nome));
  const leiaMe = path.join(plano.pasta, 'README.md');
  if (fsImpl.existsSync(leiaMe))
    fsImpl.writeFileSync(leiaMe, fsImpl.readFileSync(leiaMe, 'utf8')
      .replace(/^# Projeto novo.*$/m, '# ' + plano.nome + ' — padrão Renato'));
  passos.push({ item: 'Pasta local', estado: 'criada',
    detalhe: plano.pasta + ' a partir de template-projeto (site simples + Admin, serviço ' + plano.worker + ')' });
  return true;
}

async function criarProjeto(opcoes, deps) {
  deps = deps || {};
  const plano = montarPlano(opcoes);
  const ctx = {
    fetchImpl: deps.fetchImpl || fetch,
    fsImpl: deps.fsImpl || fs,
    sqlImpl: deps.sqlImpl || null,
    env: deps.env || process.env,
    passos: [], pendencias: [],
  };
  const resultado = { plano, dryRun: Boolean(opcoes.dryRun),
    passos: ctx.passos, pendencias: ctx.pendencias,
    idProjetoVfp05: null, neon: null, cartao: null };

  if (opcoes.dryRun) {
    ctx.passos.push(
      { item: 'Projeto Neon', estado: 'simulado',
        detalhe: 'usaria/criaria o projeto Neon "' + plano.neonProjeto + '", banco ' + plano.banco +
          (ctx.env.NEON_API_KEY ? ' (NEON_API_KEY presente no ambiente)' : ' (sem NEON_API_KEY: viraria pendência no cartão)') },
      { item: 'Tabela configurar A–F', estado: 'simulado',
        detalhe: 'criaria/conferiria as 6 linhas A–F vazias, sem tocar em valores existentes' },
      { item: 'VFP05: projeto + Deploy/Conexao/Espacos/Segredos', estado: 'simulado',
        detalhe: 'registraria "' + plano.nome + '" (nome limpo, banco_de_dados, deploy, espacos, segredos-resumo, backups, estado) e os 4 objetos em ' + plano.vfp05Url + ' (idempotente)' },
      { item: 'Pasta local', estado: 'simulado',
        detalhe: 'criaria ' + plano.pasta + ' a partir de template-projeto, serviço ' + plano.worker },
    );
    if (!ctx.env.NEON_API_KEY && !plano.neonProjetoInformado)
      ctx.pendencias.push('Criar no Neon um projeto só para este projeto (nome sugerido: "' + plano.neonProjeto + '") — ou salvar a NEON_API_KEY (letra C) de um projeto existente e rodar de novo, que a automação cria.');
    resultado.cartao = gerarCartao(plano, resultado);
    return resultado;
  }

  let neon = { nome: plano.neonProjeto, banco: plano.banco, connectionString: ctx.env.DATABASE_URL || null };
  try { neon = await passoNeon(plano, ctx); }
  catch (e) {
    ctx.passos.push({ item: 'Projeto Neon', estado: 'erro', detalhe: e.message });
    ctx.pendencias.push('Neon: ' + e.message + ' — conferir a NEON_API_KEY (letra C) e rodar de novo.');
  }
  resultado.neon = { id: neon.id || null, nome: neon.nome, banco: neon.banco || plano.banco };
  try { await passoConfigurar(plano, neon, ctx); }
  catch (e) {
    ctx.passos.push({ item: 'Tabela configurar A–F', estado: 'erro', detalhe: e.message });
    ctx.pendencias.push('Tabela configurar: ' + e.message);
  }
  if (opcoes.semVfp05) {
    ctx.passos.push({ item: 'VFP05: projeto + 4 objetos', estado: 'pulado', detalhe: '--sem-vfp05' });
  } else {
    try { resultado.idProjetoVfp05 = await passoVfp05(plano, neon, ctx); }
    catch (e) {
      ctx.passos.push({ item: 'VFP05: projeto + 4 objetos', estado: 'erro', detalhe: e.message });
      ctx.pendencias.push('VFP05: ' + e.message + ' — rodar de novo registra sem duplicar.');
    }
  }
  if (opcoes.semPasta) {
    ctx.passos.push({ item: 'Pasta local', estado: 'pulado', detalhe: '--sem-pasta' });
  } else {
    try { passoPasta(plano, ctx); }
    catch (e) {
      ctx.passos.push({ item: 'Pasta local', estado: 'erro', detalhe: e.message });
      ctx.pendencias.push('Pasta local: ' + e.message);
    }
  }
  resultado.cartao = gerarCartao(plano, resultado);
  // Cartão na pasta do projeto (e/ou no caminho pedido). Sem segredos.
  const destinos = [];
  if (!opcoes.semPasta && ctx.fsImpl.existsSync(plano.pasta))
    destinos.push(path.join(plano.pasta, 'CARTAO-PROJETO.md'));
  if (opcoes.cartao) destinos.push(path.resolve(opcoes.cartao));
  for (const destino of destinos) ctx.fsImpl.writeFileSync(destino, resultado.cartao);
  if (destinos.length)
    ctx.passos.push({ item: 'Cartão do projeto', estado: 'gravado', detalhe: destinos.join(' · ') });
  resultado.cartao = gerarCartao(plano, resultado); // cartão final já com o passo do cartão
  for (const destino of destinos) ctx.fsImpl.writeFileSync(destino, resultado.cartao);
  return resultado;
}

const AJUDA = [
  'Uso: node ferramentas/criar-projeto.cjs "Nome do Projeto" [opções]',
  '',
  'Coleta/cria automaticamente: projeto Neon (um por projeto), tabela',
  'configurar A–F vazia, projeto + objetos Deploy/Conexao/Espacos/Segredos',
  'no VFP05, pasta local do template-projeto e CARTAO-PROJETO.md.',
  'Idempotente: rodar de novo não duplica. Nenhum valor de chave é exibido.',
  '',
  'Opções:',
  '  --dry-run            só mostra o plano e o cartão, não cria nada',
  '  --neon-projeto X     projeto Neon existente (nome ou id); sem ele, usa o slug do nome',
  '  --repo dono/repo     repositório GitHub (objeto Espacos)',
  '  --pasta caminho      pasta local (padrão: ../<slug> ao lado do framework)',
  '  --url https://...    endereço do site no ar (objeto Deploy)',
  '  --descricao "..."    descritivo do projeto no VFP05',
  '  --plataforma X       cloudflare-worker | github-pages | nenhum | ...',
  '  --space slug         Space do Muse do projeto (objeto Espacos)',
  '  --banco nome         banco no Neon (padrão: neondb)',
  '  --backups caminho    pasta de backup (padrão: <pasta>/backups)',
  '  --vfp05-url url      API do VFP05 (padrão: ' + VFP05_PADRAO + ')',
  '  --sem-vfp05          não registrar no VFP05',
  '  --sem-pasta          não criar a pasta local',
  '  --cartao caminho     gravar o cartão também neste caminho',
  '',
  'Ambiente (opcional, valores nunca exibidos): NEON_API_KEY para',
  'criar/conferir o projeto Neon; DATABASE_URL para criar a configurar.',
].join('\n');

if (require.main === module) {
  (async () => {
    let opcoes;
    try { opcoes = analisarArgs(process.argv.slice(2)); }
    catch (e) { console.error(e.message + '\n\n' + AJUDA); process.exit(1); }
    if (opcoes.ajuda || !opcoes.nome) { console.log(AJUDA); process.exit(opcoes.ajuda ? 0 : 1); }
    try {
      const r = await criarProjeto(opcoes);
      for (const p of r.passos) console.log('- ' + p.item + ': ' + p.estado + ' — ' + p.detalhe);
      if (r.pendencias.length) {
        console.log('\nPendências (também no cartão):');
        for (const p of r.pendencias) console.log('  [ ] ' + p);
      }
      console.log('\n' + r.cartao);
    } catch (e) {
      console.error('Não deu para criar o projeto: ' + e.message);
      process.exit(1);
    }
  })();
}

module.exports = { analisarArgs, slugificar, limparNome, montarPlano,
  payloadProjeto, payloadsObjetos, gerarCartao, criarProjeto, VFP05_PADRAO };
