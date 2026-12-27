// Teste do padrão acesso direto/desenvolvimento x produção
// (api/acesso.cjs + integração na API genérica). Loja em memória,
// nenhum segredo real: token de mentira só neste teste.
'use strict';
const assert = require('assert');
const { criarAcesso } = require('../api/acesso.cjs');
const { criarApiGenerica } = require('../api/generica.cjs');

const env = { ADMIN_TOKEN: 'token-de-teste', DATABASE_URL: 'postgres://teste' };
function lojaMemoria() {
  const mapa = new Map();
  return { mapa,
    listar: async () => new Map(mapa),
    salvar: async (e, nome, valor) => { mapa.set(nome, valor); } };
}
const req = (caminho, metodo, corpo, cab) => new Request(
  'http://teste' + caminho, { method: metodo || 'GET',
    headers: Object.assign({ 'Content-Type': 'application/json' }, cab || {}),
    body: corpo === undefined ? undefined : JSON.stringify(corpo) });

(async () => {
  let n = 0;
  const ok = (cond, nome) => { assert(cond, nome); n++; console.log('ok -', nome); };

  const loja = lojaMemoria();
  const acesso = criarAcesso({ loja });

  // Padrão inicial: desenvolvimento, acesso direto ligado.
  let r = await acesso.tratar(req('/api/modo'), env);
  let d = await r.json();
  ok(r.status === 200 && d.producao === false && d.acessoDireto === true,
    'modo inicial é desenvolvimento com acesso direto');

  // Acesso direto emite passe; passe vale como desenvolvimento.
  r = await acesso.tratar(req('/api/acesso-direto', 'POST', {}), env);
  d = await r.json();
  ok(r.status === 200 && d.acesso && d.desenvolvimento === true,
    'acesso direto emite passe sem senha');
  const passe = d.acesso;
  ok(await acesso.ehDesenvolvimento(
    req('/api/x', 'GET', undefined, { 'X-Acesso-Desenvolvimento': passe }), env),
    'passe válido no cabeçalho');
  ok(await acesso.ehDesenvolvimento(
    req('/api/x', 'GET', undefined, { Cookie: 'acesso_desenvolvimento=' + passe }), env),
    'passe válido no cookie');
  ok(!(await acesso.ehDesenvolvimento(
    req('/api/x', 'GET', undefined, { 'X-Acesso-Desenvolvimento': passe + 'x' }), env)),
    'passe adulterado não vale');

  // Interruptor: passe de desenvolvimento NÃO muda; sem token também não.
  r = await acesso.tratar(req('/api/modo', 'POST', { producao: true },
    { 'X-Acesso-Desenvolvimento': passe }), env);
  ok(r.status === 401, 'acesso direto não liga produção');
  r = await acesso.tratar(req('/api/modo', 'POST', { producao: true }), env);
  ok(r.status === 401, 'sem token não liga produção');
  ok((await acesso.estado(env)).producao === false, 'modo não mudou nas recusas');

  // Token Admin liga produção: acesso direto some e passe morre.
  r = await acesso.tratar(req('/api/modo', 'POST', { producao: true },
    { 'X-Admin-Token': env.ADMIN_TOKEN }), env);
  d = await r.json();
  ok(r.status === 200 && d.producao === true && d.acessoDireto === false,
    'token Admin liga produção');
  ok(loja.mapa.get('MODO_PRODUCAO') === '1', 'modo persistido na configurar');
  r = await acesso.tratar(req('/api/acesso-direto', 'POST', {}), env);
  ok(r.status === 403, 'em produção acesso direto é recusado');
  ok(!(await acesso.ehDesenvolvimento(
    req('/api/x', 'GET', undefined, { 'X-Acesso-Desenvolvimento': passe }), env)),
    'passe antigo morre ao ligar produção');

  // Reversível só pelo Admin.
  r = await acesso.tratar(req('/api/modo', 'POST', { producao: false },
    { 'X-Acesso-Desenvolvimento': passe }), env);
  ok(r.status === 401, 'acesso direto não desliga produção');
  r = await acesso.tratar(req('/api/modo', 'POST', { producao: false },
    { 'X-Admin-Token': env.ADMIN_TOKEN }), env);
  ok(r.status === 200 && (await r.json()).acessoDireto === true,
    'token Admin volta para desenvolvimento');

  // Login de administrador com senha também muda (autenticadoReal).
  r = await acesso.tratar(req('/api/modo', 'POST', { producao: true }), env,
    { autenticadoReal: async () => true });
  ok(r.status === 200, 'admin logado com senha liga produção');
  await acesso.definir(req('/api/modo', 'POST', {},
    { 'X-Admin-Token': env.ADMIN_TOKEN }), env, false);

  // Integração API genérica: dados/objeto Admin aceitam o passe em
  // desenvolvimento; configurar (salvar chave) continua só token.
  const loja2 = lojaMemoria();
  const sqlFalso = async (e, query) => {
    if (/information_schema/.test(query))
      return [{ column_name: 'id' }, { column_name: 'nome' }];
    if (/^insert into produtos/.test(query)) return [{ id: 1, nome: 'Teste' }];
    return [];
  };
  const api = criarApiGenerica({
    servico: 'teste', versao: '0.0.1', tabelas: ['produtos'],
    publicas: [], lojaConfigurar: loja2, sqlImpl: sqlFalso,
    objetos: { Vendas: { resumo: async () => ({ total: 1 }) } },
  });
  r = await api.tratar(req('/api/acesso-direto', 'POST', {}), env);
  const passe2 = (await r.json()).acesso;
  const cabDev = { 'X-Acesso-Desenvolvimento': passe2 };
  r = await api.tratar(req('/api/dados/produtos', 'POST',
    { acao: 'insert', dados: { nome: 'Teste' } }, cabDev), env);
  ok(r.status === 200, 'escrita de dados com acesso direto em desenvolvimento');
  r = await api.tratar(req('/api/objeto/Vendas/resumo', 'POST', {}, cabDev), env);
  ok(r.status === 200, 'objeto Admin com acesso direto em desenvolvimento');
  r = await api.tratar(req('/api/configurar', 'POST',
    { nome: 'ADMIN_TOKEN', valor: 'tentativa' }, cabDev), env);
  ok(r.status === 401, 'salvar chave com acesso direto é recusado (só token)');
  r = await api.tratar(req('/api/configurar/aplicar', 'POST', {}, cabDev), env);
  ok(r.status === 401, 'aplicar com acesso direto é recusado (só token)');
  r = await api.tratar(req('/api/modo', 'POST', { producao: true },
    { 'X-Admin-Token': env.ADMIN_TOKEN }), env);
  ok(r.status === 200, 'interruptor pela API genérica com token');
  r = await api.tratar(req('/api/dados/produtos', 'POST',
    { acao: 'insert', dados: { nome: 'Teste' } }, cabDev), env);
  ok(r.status === 401, 'em produção escrita com passe é recusada');
  r = await api.tratar(req('/api/dados/produtos', 'POST',
    { acao: 'insert', dados: { nome: 'Teste' } },
    { 'X-Admin-Token': env.ADMIN_TOKEN }), env);
  ok(r.status === 200, 'em produção escrita com token continua');

  console.log('\n' + n + ' testes de acesso OK');
})().catch((e) => { console.error('FALHOU:', e.message); process.exit(1); });
