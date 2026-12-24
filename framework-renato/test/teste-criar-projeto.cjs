// Teste da automação de projeto novo (ferramentas/criar-projeto.cjs)
// com Neon e VFP05 falsos em memória + SQL falso: nenhum projeto real
// é tocado, nenhum valor real de chave existe aqui.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { analisarArgs, slugificar, limparNome, montarPlano, payloadProjeto,
  criarProjeto } =
  require('../ferramentas/criar-projeto.cjs');

const URI_FALSA = 'postgresql://usuario:senha-de-teste@host-falso.neon.tech/neondb';

// Neon + VFP05 falsos, com estado, para provar idempotência.
function mundoFalso() {
  const estado = {
    neonProjetos: [], // {id, name}
    vfp05: { projetos: [], deploy: [], espacos: [], conexao: [], segredos: [] },
    seq: 0, chamadas: [],
  };
  const resposta = (dados, status) => ({
    ok: (status || 200) < 300, status: status || 200,
    json: async () => dados,
  });
  const fetchImpl = async (url, op) => {
    op = op || {};
    const metodo = op.method || 'GET';
    const corpo = op.body ? JSON.parse(op.body) : null;
    estado.chamadas.push({ url, metodo, corpo });
    // --- Neon ---
    if (url === 'https://console.neon.tech/api/v2/projects' && metodo === 'GET')
      return resposta({ projects: estado.neonProjetos });
    if (url === 'https://console.neon.tech/api/v2/projects' && metodo === 'POST') {
      const projeto = { id: 'projeto-falso-123', name: corpo.project.name };
      estado.neonProjetos.push(projeto);
      return resposta({ project: projeto, branch: { name: 'main' },
        databases: [{ name: 'neondb' }],
        connection_uris: [{ connection_uri: URI_FALSA }] });
    }
    if (url.includes('/connection_uri'))
      return resposta({ uri: URI_FALSA });
    // --- VFP05 ---
    const mPut = url.match(/^https:\/\/vfp05\.linkportal\.workers\.dev\/api\/projetos\/(\d+)$/);
    if (mPut && metodo === 'PUT') {
      const linha = estado.vfp05.projetos.find((x) => x.id === Number(mPut[1]));
      if (!linha) return resposta({ error: 'projeto não encontrado' }, 404);
      Object.assign(linha, corpo);
      return resposta(linha);
    }
    const m = url.match(/^https:\/\/vfp05\.linkportal\.workers\.dev\/api\/(projetos|deploy|espacos|conexao|segredos)(\?.*)?$/);
    if (m) {
      const tabela = estado.vfp05[m[1]];
      if (metodo === 'GET') return resposta(tabela);
      const linha = { id: ++estado.seq, ...corpo };
      if (m[1] === 'segredos') linha.configurada = false;
      tabela.push(linha);
      return resposta(linha, 201);
    }
    throw new Error('fetch falso não conhece: ' + metodo + ' ' + url);
  };
  const sqlChamadas = [];
  const sqlImpl = async (connectionString, query, params) => {
    sqlChamadas.push({ connectionString, query, params });
    if (query.includes('information_schema'))
      return [{ column_name: 'chave' }, { column_name: 'valor' },
        { column_name: 'atualizado_em' }];
    return [];
  };
  return { estado, fetchImpl, sqlImpl, sqlChamadas };
}

(async () => {
  // argumentos, slug e validações
  assert.strictEqual(slugificar('Meu Projeto Açaí 01'), 'meu-projeto-acai-01');
  const args = analisarArgs(['Projeto', 'Exemplo', '--dry-run', '--repo', 'linkportal/Exemplo']);
  assert.strictEqual(args.nome, 'Projeto Exemplo');
  assert.strictEqual(args.dryRun, true);
  assert.throws(() => analisarArgs(['X', '--repo']), /falta o valor/);
  assert.throws(() => montarPlano({ nome: 'X', repo: 'sem-barra' }), /dono\/repo/);
  assert.throws(() => montarPlano({ nome: 'X', url: 'sem-http' }), /http/);
  assert.throws(() => montarPlano({ nome: ' ' }), /nome do projeto/);
  // nome limpo e uma informação por coluna no registro do VFP05
  assert.strictEqual(limparNome('Neon: kaiross'), 'kaiross');
  const planoNeon = montarPlano({ nome: 'Neon: kaiross' });
  assert.strictEqual(planoNeon.nome, 'kaiross');
  assert.strictEqual(planoNeon.neonProjeto, 'kaiross');
  const registro = payloadProjeto(
    montarPlano({ nome: 'Meu Projeto', repo: 'linkportal/MeuProjeto',
      url: 'https://meu.workers.dev', pasta: '/tmp/meu-projeto' }),
    { nome: 'meu-projeto', banco: 'neondb' });
  assert.deepStrictEqual(
    [registro.nome, registro.banco_de_dados, registro.deploy, registro.espacos,
     registro.segredos, registro.backups, registro.estado, registro.status],
    ['Meu Projeto', 'meu-projeto', 'https://meu.workers.dev',
     'linkportal/MeuProjeto', 'A não · B não · C não · D não · E não · F não',
     '/tmp/meu-projeto/backups', 'ativo', 'ativo']);
  assert.strictEqual(payloadProjeto(montarPlano({ nome: 'Sem Site' }), null).estado,
    'vazio', 'sem url, estado vazio');

  // 1) dry-run: não chama rede, não cria pasta, cartão A–F sem segredo
  const pastaDry = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-dry-'));
  fs.rmSync(pastaDry, { recursive: true });
  let redeChamada = false;
  const seco = await criarProjeto(
    { nome: 'Projeto Exemplo', dryRun: true, pasta: pastaDry,
      repo: 'linkportal/ProjetoExemplo', url: 'https://exemplo.workers.dev' },
    { env: {}, fetchImpl: async () => { redeChamada = true; throw new Error('rede no dry-run'); } });
  assert.strictEqual(redeChamada, false);
  assert.strictEqual(fs.existsSync(pastaDry), false);
  assert.ok(seco.passos.every((p) => p.estado === 'simulado'));
  assert.ok(seco.pendencias.some((p) => p.includes('Neon')));
  for (const chave of ['ADMIN_TOKEN', 'DATABASE_URL', 'NEON_API_KEY',
    'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'PASTA_BACKUP'])
    assert.ok(seco.cartao.includes(chave), 'cartão sem ' + chave);
  assert.ok(seco.cartao.includes('Onde pegar') && seco.cartao.includes('Workers Scripts: Edit'));
  assert.ok(!seco.cartao.includes('postgresql://'), 'cartão sem connection string');

  // 2) criação completa com mocks: Neon novo, configurar, VFP05, pasta
  const mundo = mundoFalso();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-'));
  fs.rmSync(pasta, { recursive: true });
  const opcoes = { nome: 'Projeto Exemplo', pasta,
    repo: 'linkportal/ProjetoExemplo', url: 'https://exemplo.workers.dev',
    space: 'projeto-exemplo' };
  const deps = { env: { NEON_API_KEY: 'chave-neon-de-teste' },
    fetchImpl: mundo.fetchImpl, sqlImpl: mundo.sqlImpl };
  const r1 = await criarProjeto(opcoes, deps);
  assert.strictEqual(mundo.estado.neonProjetos.length, 1);
  assert.strictEqual(mundo.estado.neonProjetos[0].name, 'projeto-exemplo');
  const inserts = mundo.sqlChamadas.filter((c) => c.query.startsWith('insert into configurar'));
  assert.strictEqual(inserts.length, 6, '6 linhas A–F na configurar');
  assert.ok(inserts.every((c) => c.query.includes('do nothing')), 'não sobrescreve valor existente');
  assert.deepStrictEqual(inserts.map((c) => c.params[0]),
    ['ADMIN_TOKEN', 'DATABASE_URL', 'NEON_API_KEY', 'CLOUDFLARE_API_TOKEN',
     'CLOUDFLARE_ACCOUNT_ID', 'PASTA_BACKUP']);
  const v = mundo.estado.vfp05;
  assert.strictEqual(v.projetos.length, 1);
  assert.strictEqual(v.deploy.length, 1);
  assert.strictEqual(v.conexao.length, 1);
  assert.strictEqual(v.espacos.length, 1);
  assert.strictEqual(v.segredos.length, 6);
  assert.ok(v.segredos.every((s) => s.configurada === false && !('valor' in s)));
  assert.ok(v.deploy[0].id_projeto === v.projetos[0].id &&
    v.conexao[0].projeto_neon.includes('projeto-exemplo') &&
    v.espacos[0].repositorio === 'linkportal/ProjetoExemplo');
  assert.strictEqual(r1.idProjetoVfp05, v.projetos[0].id);
  // registro já nasce com uma informação por coluna (grid ordenável)
  const reg = v.projetos[0];
  assert.strictEqual(reg.nome, 'Projeto Exemplo');
  assert.strictEqual(reg.banco_de_dados, 'projeto-exemplo');
  assert.strictEqual(reg.deploy, 'https://exemplo.workers.dev');
  assert.strictEqual(reg.espacos, 'linkportal/ProjetoExemplo');
  assert.strictEqual(reg.segredos, 'A não · B não · C não · D não · E não · F não');
  assert.strictEqual(reg.backups, path.join(pasta, 'backups'));
  assert.strictEqual(reg.estado, 'ativo');
  assert.strictEqual(v.espacos[0].pasta_backup, path.join(pasta, 'backups'));
  // pasta do template, serviço trocado, cartão gravado, sem segredo em nada
  assert.ok(fs.existsSync(path.join(pasta, 'public', 'index.html')));
  assert.ok(fs.readFileSync(path.join(pasta, 'api', 'servidor.cjs'), 'utf8')
    .includes('projeto-exemplo-api'));
  const cartao = fs.readFileSync(path.join(pasta, 'CARTAO-PROJETO.md'), 'utf8');
  assert.ok(cartao.includes('Deploy') && cartao.includes('Conexao') &&
    cartao.includes('Espacos') && cartao.includes('Segredos'));
  assert.ok(!JSON.stringify(r1).includes('senha-de-teste') &&
    !cartao.includes('senha-de-teste') && !cartao.includes('chave-neon-de-teste'),
    'nenhum valor de segredo no resultado/cartão');

  // 3) rodar de novo: idempotente, nada duplica em lugar nenhum
  const r2 = await criarProjeto(opcoes, deps);
  assert.strictEqual(mundo.estado.neonProjetos.length, 1);
  assert.strictEqual(v.projetos.length, 1);
  assert.strictEqual(v.deploy.length, 1);
  assert.strictEqual(v.conexao.length, 1);
  assert.strictEqual(v.espacos.length, 1);
  assert.strictEqual(v.segredos.length, 6);
  assert.ok(r2.passos.some((p) => p.item === 'Projeto Neon' && p.estado === 'já existia'));
  assert.ok(r2.passos.some((p) => p.item === 'Pasta local' && p.estado === 'já existia'));
  assert.ok(r2.passos.filter((p) => p.item.startsWith('VFP05: objeto'))
    .every((p) => p.estado === 'já existia'));
  fs.rmSync(pasta, { recursive: true });

  // 4) sem NEON_API_KEY, com --neon-projeto: referência + pendência,
  //    mas VFP05 e pasta acontecem do mesmo jeito
  const mundo2 = mundoFalso();
  const pasta2 = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-semchave-'));
  fs.rmSync(pasta2, { recursive: true });
  const r3 = await criarProjeto(
    { nome: 'Outro Projeto', pasta: pasta2, neonProjeto: 'outro-projeto' },
    { env: {}, fetchImpl: mundo2.fetchImpl, sqlImpl: mundo2.sqlImpl });
  assert.strictEqual(mundo2.estado.neonProjetos.length, 0, 'não cria Neon sem chave');
  assert.strictEqual(mundo2.sqlChamadas.length, 0, 'sem conexão, não mexe na configurar');
  assert.ok(r3.pendencias.some((p) => p.includes('outro-projeto')));
  assert.strictEqual(mundo2.estado.vfp05.projetos.length, 1);
  assert.strictEqual(mundo2.estado.vfp05.segredos.length, 6);
  assert.strictEqual(mundo2.estado.vfp05.conexao[0].projeto_neon, 'outro-projeto');
  assert.ok(fs.existsSync(path.join(pasta2, 'CARTAO-PROJETO.md')));
  fs.rmSync(pasta2, { recursive: true });

  // 5) projeto antigo no VFP05 ("Neon: legado", sem as colunas novas):
  //    rodar de novo limpa o nome e preenche só as colunas vazias,
  //    sem duplicar e sem apagar o que já estava editado
  const mundo3 = mundoFalso();
  mundo3.estado.vfp05.projetos.push({ id: 42, nome: 'Neon: legado',
    descritivo: 'descritivo editado na mão', status: 'pausado' });
  const pasta3 = fs.mkdtempSync(path.join(os.tmpdir(), 'criar-projeto-legado-'));
  fs.rmSync(pasta3, { recursive: true });
  await criarProjeto(
    { nome: 'legado', pasta: pasta3, neonProjeto: 'legado',
      repo: 'linkportal/Legado' },
    { env: {}, fetchImpl: mundo3.fetchImpl, sqlImpl: mundo3.sqlImpl });
  assert.strictEqual(mundo3.estado.vfp05.projetos.length, 1, 'não duplicou');
  const legado = mundo3.estado.vfp05.projetos[0];
  assert.strictEqual(legado.nome, 'legado', 'nome limpo, sem Neon:');
  assert.strictEqual(legado.banco_de_dados, 'legado');
  assert.strictEqual(legado.espacos, 'linkportal/Legado');
  assert.strictEqual(legado.segredos,
    'A não · B não · C não · D não · E não · F não');
  assert.strictEqual(legado.backups, path.join(pasta3, 'backups'));
  assert.strictEqual(legado.estado, 'pausado', 'status antigo vira estado');
  assert.strictEqual(legado.descritivo, 'descritivo editado na mão',
    'edição manual preservada');
  assert.strictEqual(mundo3.estado.vfp05.segredos.length, 6);
  fs.rmSync(pasta3, { recursive: true });

  console.log('TODOS OS TESTES DE CRIAR-PROJETO PASSARAM');
})().catch((e) => { console.error('FALHOU:', e.stack || e.message); process.exit(1); });
