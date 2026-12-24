// Teste da automação de projeto novo completo (ferramentas/
// criar-projeto.cjs) com Neon, GitHub, Cloudflare e VFP05 falsos em
// memória: nenhum projeto real é tocado, nenhum valor real existe.
// Padrão provado: nasce completo sem cartão — configurar A–F
// preenchida (D inválido não copia e não trava), repo, Worker com
// secrets, VFP05 com 4 objetos, idempotente, nenhum valor exposto.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { analisarArgs, slugificar, limparNome, montarPlano, payloadProjeto,
  criarProjeto } = require('../ferramentas/criar-projeto.cjs');

const URI_FALSA = 'postgresql://usuario:senha-de-teste@host-falso.neon.tech/projeto_exemplo';
const FONTE = {
  NEON_API_KEY: 'chave-neon-fonte-teste',
  CLOUDFLARE_API_TOKEN: 'token-cloudflare-invalido-teste',
  CLOUDFLARE_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
};

function mundoFalso() {
  const estado = {
    neonProjetos: [], bancos: {}, configurar: new Map(),
    vfp05: { projetos: [], deploy: [], espacos: [], conexao: [], segredos: [] },
    seq: 0, repoExiste: false, repoArquivos: [], worker: null, rotaDesligada: false,
  };
  const neonApi = async (metodo, caminho, corpo) => {
    if (caminho.startsWith('/projects?')) return { projects: estado.neonProjetos };
    if (caminho === '/projects' && metodo === 'POST') {
      const projeto = { id: 'projeto-falso-123', name: corpo.project.name };
      estado.neonProjetos.push(projeto);
      estado.bancos[projeto.id] = [{ name: 'neondb', owner_name: 'neondb_owner' }];
      return { project: projeto };
    }
    let m = caminho.match(/^\/projects\/([^/]+)\/branches$/);
    if (m) return { branches: [{ id: 'br-falso', name: 'main', primary: true }] };
    m = caminho.match(/^\/projects\/([^/]+)\/branches\/([^/]+)\/databases$/);
    if (m && metodo === 'GET') return { databases: estado.bancos[m[1]] || [] };
    if (m && metodo === 'POST') {
      estado.bancos[m[1]].push({ name: corpo.database.name, owner_name: corpo.database.owner_name });
      return { database: corpo.database };
    }
    if (caminho.includes('/connection_uri')) return { uri: URI_FALSA };
    throw new Error('neon falso não conhece: ' + metodo + ' ' + caminho);
  };
  // SQL falso com estado: a configurar guarda de verdade (em memória).
  const sqlImpl = async (connectionString, query, params) => {
    assert.strictEqual(connectionString, URI_FALSA);
    if (query.startsWith('create table')) return [];
    if (query.includes('information_schema'))
      return [{ column_name: 'chave' }, { column_name: 'valor' },
        { column_name: 'atualizado_em' }];
    if (query.startsWith('select chave as k'))
      return [...estado.configurar].map(([k, v]) => ({ k, v }));
    if (query.startsWith('insert into configurar')) {
      // escrita em lote: pares (chave, valor) em uma chamada só
      estado.escritasConfigurar = (estado.escritasConfigurar || 0) + 1;
      for (let i = 0; i < params.length; i += 2)
        estado.configurar.set(params[i], params[i + 1] ?? null);
      return [];
    }
    if (query.startsWith('update configurar')) {
      estado.configurar.set(params[0], params[1]);
      return [];
    }
    throw new Error('sql falso não conhece: ' + query);
  };
  const resposta = (dados, status) => ({
    ok: (status || 200) < 300, status: status || 200,
    json: async () => dados,
  });
  const fetchImpl = async (url, op) => {
    op = op || {};
    const metodo = op.method || 'GET';
    const corpo = op.body ? JSON.parse(op.body) : null;
    if (url.endsWith('/api/health'))
      return resposta({ ok: true, database: 'neon conectado', escrita: 'com token Admin' });
    if (url.endsWith('/api/configurar')) {
      assert.ok(op.headers['X-Admin-Token'], 'Admin conferido com o token gerado');
      return resposta({ chaves: [
        { letra: 'A', configurada: true }, { letra: 'B', configurada: true },
        { letra: 'C', configurada: true }, { letra: 'D', configurada: false },
        { letra: 'E', configurada: true }, { letra: 'F', configurada: true }] });
    }
    const mPut = url.match(/^https:\/\/vfp05\.linkportal\.workers\.dev\/api\/(projetos|deploy|espacos|conexao|segredos)\/(\d+)$/);
    if (mPut && metodo === 'PUT') {
      const linha = estado.vfp05[mPut[1]].find((x) => x.id === Number(mPut[2]));
      if (!linha) return resposta({ error: 'não encontrado' }, 404);
      // VFP05 ao vivo ainda recusa o campo de estado em Segredos
      if (mPut[1] === 'segredos' && corpo && 'configurada' in corpo)
        return resposta({ error: 'campo(s) desconhecido(s) em Segredos: configurada' }, 400);
      Object.assign(linha, corpo);
      return resposta(linha);
    }
    const m = url.match(/^https:\/\/vfp05\.linkportal\.workers\.dev\/api\/(projetos|deploy|espacos|conexao|segredos)(\?.*)?$/);
    if (m) {
      const tabela = estado.vfp05[m[1]];
      if (metodo === 'GET') return resposta(tabela);
      if (m[1] === 'segredos' && corpo && 'configurada' in corpo)
        return resposta({ error: 'campo(s) desconhecido(s) em Segredos: configurada' }, 400);
      const linha = { id: ++estado.seq, ...corpo };
      tabela.push(linha);
      return resposta(linha, 201);
    }
    throw new Error('fetch falso não conhece: ' + metodo + ' ' + url);
  };
  const github = {
    dono: async () => 'linkportal',
    existe: async () => estado.repoExiste,
    criar: async () => { estado.repoExiste = true; return {}; },
    empurrar: async (owner, repo, arquivos) => {
      estado.repoArquivos = arquivos; return {};
    },
  };
  const cloudflare = {
    publicar: async ({ worker, codigo, segredos }) => {
      estado.worker = { worker, codigo, segredosNomes: Object.keys(segredos).sort() };
      return { url: 'https://' + worker + '.linkportal.workers.dev' };
    },
    desativarRota: async () => { estado.rotaDesligada = true; },
  };
  const deps = {
    env: {}, fetchImpl, sqlImpl, neonApi, github, cloudflare,
    fonteValores: async () => ({ valores: { ...FONTE }, origem: 'motos/neondb' }),
    validarChave: async (nome, valor) =>
      nome === 'CLOUDFLARE_API_TOKEN' ? false : Boolean(valor),
  };
  return { estado, deps };
}

(async () => {
  assert.strictEqual(slugificar('Meu Projeto Açaí 01'), 'meu-projeto-acai-01');
  const args = analisarArgs(['Projeto', 'Exemplo', '--dry-run']);
  assert.strictEqual(args.nome, 'Projeto Exemplo');
  assert.throws(() => analisarArgs(['X', '--repo']), /falta o valor/);
  assert.throws(() => montarPlano({ nome: 'X', repo: 'sem-barra' }), /dono\/repo/);
  assert.strictEqual(limparNome('Neon: kaiross'), 'kaiross');
  const plano = montarPlano({ nome: 'Projeto Exemplo' });
  assert.strictEqual(plano.banco, 'projeto_exemplo');
  assert.strictEqual(plano.repoNome, 'ProjetoExemplo');
  assert.strictEqual(plano.worker, 'projeto-exemplo-api');
  const registro = payloadProjeto(
    { ...plano, repo: 'linkportal/ProjetoExemplo',
      url: 'https://projeto-exemplo-api.linkportal.workers.dev' },
    { nome: 'projeto-exemplo' },
    { ADMIN_TOKEN: true, DATABASE_URL: true, NEON_API_KEY: true,
      CLOUDFLARE_API_TOKEN: false, CLOUDFLARE_ACCOUNT_ID: true,
      PASTA_BACKUP: true });
  assert.strictEqual(registro.segredos, 'A sim · B sim · C sim · D não · E sim · F sim');
  assert.strictEqual(registro.estado, 'ativo');

  // 1) dry-run: plano completo, nenhuma rede, nenhum cartão
  const pastaDry = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-dry-'));
  fs.rmSync(pastaDry, { recursive: true });
  const seco = await criarProjeto(
    { nome: 'Projeto Exemplo', dryRun: true, pasta: pastaDry },
    { env: {}, fetchImpl: async () => { throw new Error('rede no dry-run'); },
      neonApi: null, github: null, cloudflare: null });
  assert.strictEqual(fs.existsSync(pastaDry), false);
  assert.ok(seco.passos.every((p) => p.estado === 'simulado'));
  assert.ok(seco.resumo.includes('Sem cartão de pendências'));
  assert.ok(!('cartao' in seco) && !('pendencias' in seco));

  // 2) criação completa: Neon+banco, A–F, pasta, repo, Worker, VFP05
  const mundo = mundoFalso();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-'));
  fs.rmSync(pasta, { recursive: true });
  const opcoes = { nome: 'Projeto Exemplo', pasta };
  const r1 = await criarProjeto(opcoes, mundo.deps);
  assert.deepStrictEqual(r1.erros, []);
  assert.strictEqual(mundo.estado.neonProjetos.length, 1);
  assert.ok(mundo.estado.bancos['projeto-falso-123']
    .some((b) => b.name === 'projeto_exemplo'), 'banco criado');
  const cfg = mundo.estado.configurar;
  for (const nome of ['ADMIN_TOKEN', 'DATABASE_URL', 'NEON_API_KEY'])
    assert.ok(String(cfg.get(nome)).startsWith('enc:v1:'), nome + ' criptografada');
  assert.strictEqual(cfg.get('CLOUDFLARE_API_TOKEN'), null,
    'D inválido não é copiado');
  assert.strictEqual(cfg.get('CLOUDFLARE_ACCOUNT_ID'), FONTE.CLOUDFLARE_ACCOUNT_ID);
  assert.strictEqual(cfg.get('PASTA_BACKUP'), path.join(pasta, 'backups'));
  assert.strictEqual(mundo.estado.escritasConfigurar, 1,
    'configurar gravada em lote, uma escrita só');
  assert.deepStrictEqual(r1.estadosChaves, {
    ADMIN_TOKEN: true, DATABASE_URL: true, NEON_API_KEY: true,
    CLOUDFLARE_API_TOKEN: false, CLOUDFLARE_ACCOUNT_ID: true,
    PASTA_BACKUP: true });
  // pasta autossuficiente + repo sem segredo + Worker com secrets
  assert.ok(fs.existsSync(path.join(pasta, 'api', 'nucleo.cjs')));
  assert.ok(fs.existsSync(path.join(pasta, 'api', 'servidor-framework.cjs')));
  assert.strictEqual(fs.existsSync(path.join(pasta, 'CARTAO-PROJETO.md')), false,
    'sem cartão');
  assert.strictEqual(r1.repo, 'linkportal/ProjetoExemplo');
  assert.ok(mundo.estado.repoArquivos.length >= 8);
  assert.ok(!JSON.stringify(mundo.estado.repoArquivos).includes('senha-de-teste'));
  assert.strictEqual(r1.url, 'https://projeto-exemplo-api.linkportal.workers.dev');
  assert.deepStrictEqual(mundo.estado.worker.segredosNomes,
    ['ADMIN_TOKEN', 'DATABASE_URL']);
  assert.ok(mundo.estado.worker.codigo.includes('/api/configurar') ||
    mundo.estado.worker.codigo.includes('criarConfigurar'));
  // VFP05: projeto + 4 objetos, estados A–F, nenhum valor
  const v = mundo.estado.vfp05;
  assert.strictEqual(v.projetos.length, 1);
  assert.strictEqual(v.deploy.length, 1);
  assert.strictEqual(v.conexao.length, 1);
  assert.strictEqual(v.espacos.length, 1);
  assert.strictEqual(v.segredos.length, 6);
  assert.strictEqual(v.projetos[0].segredos, 'A sim · B sim · C sim · D não · E sim · F sim');
  assert.strictEqual(v.projetos[0].deploy, r1.url);
  assert.strictEqual(v.projetos[0].espacos, 'linkportal/ProjetoExemplo');
  assert.strictEqual(v.deploy[0].url, r1.url);
  assert.ok(v.segredos.every((s) => !('valor' in s) && !('configurada' in s)),
    'fallback sem estado quando a API ao vivo recusa; resumo no grid certo');
  // nenhum valor de segredo no resultado/resumo
  const tudo = JSON.stringify(r1);
  for (const segredo of ['senha-de-teste', FONTE.NEON_API_KEY,
    FONTE.CLOUDFLARE_API_TOKEN, FONTE.CLOUDFLARE_ACCOUNT_ID])
    assert.ok(!tudo.includes(segredo), 'valor exposto: ' + segredo);
  const tokenGuardado = cfg.get('ADMIN_TOKEN');

  // 3) rodar de novo: idempotente, token não regenera, nada duplica
  const r2 = await criarProjeto(opcoes, mundo.deps);
  assert.deepStrictEqual(r2.erros, []);
  assert.strictEqual(mundo.estado.neonProjetos.length, 1);
  assert.strictEqual(cfg.get('ADMIN_TOKEN'), tokenGuardado, 'A não regenerado');
  assert.strictEqual(v.projetos.length, 1);
  assert.strictEqual(v.deploy.length, 1);
  assert.strictEqual(v.segredos.length, 6);
  assert.ok(r2.passos.some((p) => p.item === 'Projeto Neon' && p.estado === 'já existia'));
  assert.ok(r2.passos.some((p) => p.item === 'Repo GitHub' && p.estado === 'já existia'));

  // 4) aposentar: marca e desliga rota, sem apagar nada
  const r3 = await criarProjeto({ nome: 'Projeto Exemplo', pasta, aposentar: true },
    mundo.deps);
  assert.deepStrictEqual(r3.erros, []);
  assert.strictEqual(v.projetos[0].estado, 'concluido');
  assert.strictEqual(v.projetos[0].status, 'aposentado');
  assert.strictEqual(v.deploy[0].status, 'aposentado');
  assert.strictEqual(mundo.estado.rotaDesligada, true);
  assert.strictEqual(mundo.estado.neonProjetos.length, 1, 'banco mantido');
  fs.rmSync(pasta, { recursive: true });

  // 5) projeto antigo no VFP05 sem conexões: registro limpo, edição
  //    manual preservada, erros claros em vez de cartão
  const mundo2 = mundoFalso();
  mundo2.estado.vfp05.projetos.push({ id: 42, nome: 'Neon: legado',
    descritivo: 'descritivo editado na mão', status: 'pausado' });
  const pasta2 = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-legado-'));
  fs.rmSync(pasta2, { recursive: true });
  const r4 = await criarProjeto(
    { nome: 'legado', pasta: pasta2, repo: 'linkportal/Legado',
      semGithub: true, semWorker: true },
    { ...mundo2.deps, neonApi: null });
  assert.ok(r4.erros.some((e) => e.includes('Neon')));
  assert.strictEqual(mundo2.estado.vfp05.projetos.length, 1);
  const legado = mundo2.estado.vfp05.projetos[0];
  assert.strictEqual(legado.nome, 'legado');
  assert.strictEqual(legado.descritivo, 'descritivo editado na mão');
  assert.strictEqual(legado.estado, 'pausado');
  assert.strictEqual(mundo2.estado.vfp05.segredos.length, 6);
  fs.rmSync(pasta2, { recursive: true });

  // 6) App do GitHub sem permissão de criar repo: nasce completo
  //    mesmo assim, sem erro e sem cartão
  const mundo3 = mundoFalso();
  mundo3.deps.github = { ...mundo3.deps.github,
    existe: async () => false,
    criar: async () => { throw new Error('403 Resource not accessible by integration'); } };
  const pasta3 = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-semrepo-'));
  fs.rmSync(pasta3, { recursive: true });
  const r5 = await criarProjeto({ nome: 'Sem Repo', pasta: pasta3 }, mundo3.deps);
  assert.deepStrictEqual(r5.erros, []);
  assert.strictEqual(r5.repo, null);
  assert.ok(r5.passos.some((p) => p.item === 'Repo GitHub' &&
    p.estado.includes('sem permissão')));
  assert.ok(r5.url, 'Worker publicado mesmo sem repo');
  fs.rmSync(pasta3, { recursive: true });

  console.log('TODOS OS TESTES DE CRIAR-PROJETO PASSARAM');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
