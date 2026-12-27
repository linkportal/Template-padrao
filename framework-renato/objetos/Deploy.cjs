// Objeto Deploy — onde o site de um projeto está no ar e como publica.
// Tabela `deploy`, ligada a projetos (id_projeto). Métodos reais:
// CRUD validado + conferir (health ao vivo, grava status/versão).
// Publicar de verdade é do projeto (botão Atualizar a versão, push,
// API da plataforma com o segredo): aqui `publicar` delega para a
// função que o projeto injeta, nunca guarda token.
'use strict';
const { criarCrud, erro } = require('./_crud.cjs');

const def = {
  nome: 'Deploy', tipo: 'estrutura', tabela: 'deploy',
  campos: {
    plataforma: { obrigatorio: true, descricao: 'local | cloudflare | github (opções de publicar; local = máquina do Renato com porta/start.bat/PM2)' },
    porta: { descricao: 'porta local (só plataforma local, ex.: 3130)' },
    url: { formato: /^https?:\/\/[^\s]+$/, formatoErro: 'url precisa ser um endereço http(s) válido.', descricao: 'endereço público do site no ar' },
    versao_publicada: { descricao: 'versão que está no ar' },
    health_url: { formato: /^https?:\/\/[^\s]+$/, formatoErro: 'health_url precisa ser um endereço http(s) válido.', descricao: 'endereço de conferência (/api/health, /api/versao)' },
    comando_publicar: { descricao: 'como publica (botão Atualizar a versão, push, etc.)' },
    status: { descricao: 'ativo | no-ar | sem-resposta | erro-http-N | vazio' },
    observacao: { descricao: 'nota livre' },
  },
  colunasLeitura: 'id, id_projeto, plataforma, url, versao_publicada, health_url, comando_publicar, status, observacao, porta, publicado_em, criado_em, atualizado_em',
};
const crud = criarCrud(def);

const Deploy = {
  nome: def.nome, tipo: def.tipo, tabela: def.tabela,
  campos: Object.fromEntries(Object.entries(def.campos).map(([k, v]) => [k, v.descricao])),
  validar: (dados, parcial) => crud.validar(dados, parcial),
  metodos: {
    listar: (sql, idProjeto) => crud.listar(sql, idProjeto),
    obter: (sql, id) => crud.obter(sql, id),
    criar: (sql, dados) => crud.criar(sql, dados),
    atualizar: (sql, id, dados) => crud.atualizar(sql, id, dados),
    excluir: (sql, id) => crud.excluir(sql, id),
    // Confere o health ao vivo e grava status/versão conferidos.
    async conferir(sql, id, fetchImpl) {
      const deploy = await crud.obter(sql, id);
      const alvo = deploy.health_url ||
        (deploy.url ? deploy.url.replace(/\/+$/, '') + '/api/health' : '');
      if (!alvo) throw erro(400, 'este deploy não tem url nem health_url para conferir.');
      let status = 'sem-resposta', versao = deploy.versao_publicada, detalhe = '';
      try {
        const r = await (fetchImpl || fetch)(alvo, { signal: AbortSignal.timeout(10000) });
        const texto = await r.text();
        let j = null;
        try { j = JSON.parse(texto); } catch { /* site estático: só o HTTP importa */ }
        status = r.ok ? 'no-ar' : 'erro-http-' + r.status;
        if (j && (j.versao || j.version)) versao = String(j.versao || j.version);
        if (j && j.database) detalhe = 'banco: ' + j.database;
        if (j && j.aviso) detalhe = (detalhe ? detalhe + ' · ' : '') + j.aviso;
      } catch (e) { detalhe = 'não respondeu: ' + e.message; }
      const atualizado = await crud.atualizar(sql, id,
        { status, versao_publicada: versao });
      return { ...atualizado, conferido: alvo, detalhe };
    },
    // Publicar local (absorvido do VFP04): porta + start.bat +
    // iniciar-pm2.bat + ecosystem.config.js + watchdog /api/health.
    gerarLocal(projeto, deploy) {
      const d = deploy || {};
      const porta = Number(d.porta) || 3100 + (Number(projeto.id) || 0);
      const nome = String(projeto.nome || 'projeto').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'projeto';
      return { plataforma: 'local', porta, url: 'http://localhost:' + porta,
        health_url: 'http://localhost:' + porta + '/api/health',
        arquivos: {
          'start.bat': '@echo off\r\ncd /d %~dp0\r\nset PORT=' + porta + '\r\nnode server.js\r\n',
          'iniciar-pm2.bat': '@echo off\r\ncd /d %~dp0\r\npm2 start ecosystem.config.js\r\npm2 save\r\n',
          'ecosystem.config.js': 'module.exports = { apps: [{ name: ' + JSON.stringify(nome) +
            ', script: "server.js", autorestart: true, env: { PORT: ' + porta + ' } }] };\n',
          'watchdog.js': '// confere /api/health a cada 30s; caiu, reinicia pelo PM2\n' +
            'const { exec } = require("child_process");\nsetInterval(async () => { try { ' +
            'const r = await fetch("http://localhost:' + porta + '/api/health"); if (!r.ok) throw 0; } ' +
            'catch { exec("pm2 restart ' + nome + '"); } }, 30000);\n',
        } };
    },
    // Publicar usa o segredo da plataforma por dentro do projeto:
    // o projeto injeta publicarFn(deploy) (ex.: montarWorker + PUT na
    // API Cloudflare com keep_bindings). Sem ela, erro claro.
    async publicar(sql, id, publicarFn) {
      const deploy = await crud.obter(sql, id);
      if (typeof publicarFn !== 'function')
        throw erro(400, 'publicar precisa da função do projeto (publicarFn): ' +
          'o Deploy registra onde/como, quem publica é o projeto com o segredo dele.');
      const resultado = await publicarFn(deploy);
      const versao = resultado && (resultado.versao || resultado.version);
      const atualizado = await crud.atualizar(sql, id, {
        status: 'no-ar', ...(versao ? { versao_publicada: String(versao) } : {}),
      });
      await sql('UPDATE deploy SET publicado_em=now() WHERE id=$1', [Number(id)]);
      return { ...atualizado, publicado: true };
    },
  },
};
module.exports = Deploy;
