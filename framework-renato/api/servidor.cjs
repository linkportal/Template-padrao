// Servidor local (Node, sem dependências) + gerador do Cloudflare Worker.
// Mesmo código nos dois lados — padrão Renato: site simples + Admin de
// Configurações (A–F) + API, banco Neon Postgres.
//
// Uso num projeto:
//   const { criarServidor, montarWorker } = require('./servidor.cjs');
//   const config = { servico: 'meu-api', versao: '0.1.0',
//     tabelas: [...], publicas: [...],
//     paginas: { index: '<html>...', admin: '<html>...' } };
//   if (require.main === module) criarServidor(config, 3400).listen(...);
//   const codigoWorker = montarWorker(config); // publicar no Cloudflare
// Secrets do Worker: DATABASE_URL e ADMIN_TOKEN — aplicados pela
// automação de projeto novo / botão Aplicar nas plataformas, nunca no
// código, nunca no chat, nunca em cartão.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');
const { criarManipuladorSite } = require('./generica.cjs');

function montarManipulador(config) {
  // API genérica (health/versão/dados/configurar/objetos) + site no
  // mesmo endereço; ver api/generica.cjs.
  return criarManipuladorSite(config);
}

function criarServidor(config, porta) {
  const tratar = montarManipulador(config);
  const env = process.env; // DATABASE_URL, ADMIN_TOKEN, CHAVE_INTERNA
  const servidor = http.createServer(async (req, res) => {
    const partes = [];
    for await (const p of req) partes.push(p);
    const corpo = Buffer.concat(partes);
    const pedido = new Request('http://localhost:' + (porta || 3400) + req.url, {
      method: req.method,
      headers: req.headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : corpo,
    });
    const resposta = await tratar(pedido, env);
    res.writeHead(resposta.status, Object.fromEntries(resposta.headers.entries()));
    res.end(Buffer.from(await resposta.arrayBuffer()));
  });
  return servidor;
}

// Embute um módulo .cjs do framework dentro de uma IIFE, para o Worker
// ser um arquivo só sem colisão de nomes entre os módulos.
function embutir(arquivo, retorno) {
  const codigo = fs.readFileSync(path.join(__dirname, arquivo), 'utf8')
    .replace(/if \(typeof module !== 'undefined'[\s\S]*$/, '');
  return 'const ' + retorno.nome + ' = (() => {\n' + codigo +
    '\nreturn ' + retorno.valor + ';\n})();\n';
}

// Gera o código do Worker completo: API genérica (núcleo + Neon +
// Configurar A–F + objetos) + páginas embutidas + config do projeto.
// Objetos são funções e não vão em JSON: no Worker eles entram como
// código-fonte em config.objetosCodigo (expressão JS do registro
// nome -> métodos, usando só o contexto { sql, args, env, admin }).
// Localmente vale config.objetos (objeto de verdade).
function montarWorker(config) {
  const { paginas, objetos, objetosCodigo, ...configApi } = config;
  return '// ' + config.servico + ' Worker ' + (config.versao || '0.1.0') +
    ' — gerado pelo framework-renato (api/servidor.cjs). Não edite aqui.\n' +
    embutir('neon.cjs', { nome: '__neon', valor: '{ sqlNeon }' }) +
    embutir('configurar.cjs',
      { nome: '__configurar', valor: '{ criarConfigurar, lojaSql }' }) +
    embutir('acesso.cjs', { nome: '__acesso', valor: '{ criarAcesso }' }) +
    embutir('nucleo.cjs', { nome: '__nucleo', valor: '{ criarApi }' }) +
    embutir('generica.cjs',
      { nome: '__generica', valor: '{ criarApiGenerica, criarManipuladorSite }' }) +
    'const __config = ' + JSON.stringify(configApi) + ';\n' +
    '__config.paginas = ' + JSON.stringify(paginas || {}) + ';\n' +
    '__config.objetos = ' + (objetosCodigo || '{}') + ';\n' +
    'const __tratar = __generica.criarManipuladorSite(__config, {' +
    ' criarApi: __nucleo.criarApi,' +
    ' criarConfigurar: __configurar.criarConfigurar,' +
    ' lojaSql: __configurar.lojaSql, sqlNeon: __neon.sqlNeon,' +
    ' criarAcesso: __acesso.criarAcesso });\n' +
    'export default { fetch: (req, env) => __tratar(req, env) };\n';
}

module.exports = { criarServidor, montarWorker, montarManipulador };
