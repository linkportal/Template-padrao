// Teste de ferramentas/replicar-e-preencher.cjs com Neon/SQL falsos em
// memória: nenhum banco real tocado, nenhum valor real usado.
'use strict';
const assert = require('assert');
const { executar } = require('../ferramentas/replicar-e-preencher.cjs');

const COLUNAS = {
  projetos: ['id', 'nome', 'descritivo', 'status', 'banco_de_dados', 'deploy', 'espacos', 'segredos', 'backups', 'estado'],
  deploy: ['id', 'id_projeto', 'plataforma', 'url', 'status'],
  espacos: ['id', 'id_projeto', 'repositorio', 'pasta_local'],
  conexao: ['id', 'id_projeto', 'projeto_neon', 'banco_dados'],
  segredos: ['id', 'id_projeto', 'chave', 'onde_pegar', 'configurada', 'valor_criptografado'],
  configurar: ['chave', 'valor'],
};
const PROJETOS_FONTE = [
  { id: 4, nome: 'Exemplo 01 — Cadastro de clientes', descritivo: 'ex', status: 'ativo', banco_de_dados: '', deploy: '', espacos: '', segredos: '', backups: '', estado: 'ativo' },
  { id: 9, nome: 'vfp', descritivo: 'd', status: 'ativo', banco_de_dados: 'vfp', deploy: 'x', espacos: 'y', segredos: 'A configurada', backups: 'b', estado: 'ativo' },
  { id: 10, nome: 'motos', descritivo: 'd', status: 'ativo', banco_de_dados: 'motos', deploy: 'x', espacos: 'y', segredos: 'A configurada', backups: 'b', estado: 'ativo' },
  { id: 29, nome: 'Teste Automacao 01', descritivo: 'd', status: 'aposentado', banco_de_dados: 't', deploy: 'x', espacos: 'y', segredos: 'A sim', backups: 'b', estado: 'concluido' },
];
const FILHOS = {
  deploy: [{ id: 1, id_projeto: 9, plataforma: 'cloudflare-worker', url: 'https://vfp05.example', status: 'ativo' },
           { id: 2, id_projeto: 4, plataforma: 'x', url: 'exemplo', status: 'ativo' }],
  espacos: [{ id: 1, id_projeto: 10, repositorio: 'linkportal/Motos03', pasta_local: '/m' }],
  conexao: [{ id: 1, id_projeto: 9, projeto_neon: 'vfp', banco_dados: 'vfp05' }],
  segredos: [{ id: 1, id_projeto: 9, chave: 'ADMIN_TOKEN', onde_pegar: 'x', configurada: false },
             { id: 2, id_projeto: 10, chave: 'ADMIN_TOKEN', onde_pegar: 'x', configurada: false }],
};
const CONFIGURAR = {
  // uri -> linhas configurar (valores falsos de teste)
  'uri-motos': [
    { k: 'ADMIN_TOKEN', v: 'token-falso-motos' },
    { k: 'DATABASE_URL', v: 'uri-motos' },
    { k: 'NEON_API_KEY', v: 'napi_falsa_valida' },
    { k: 'CLOUDFLARE_API_TOKEN', v: 'cf_falso_invalido' },
    { k: 'CLOUDFLARE_ACCOUNT_ID', v: 'a'.repeat(32) },
    { k: 'PASTA_BACKUP', v: '/backups/motos' },
  ],
  'uri-vfp-vfp05': [
    { k: 'ADMIN_TOKEN', v: 'token-falso-vfp' },
    { k: 'DATABASE_URL', v: 'uri-antiga-kaiross-vfp05' },
    { k: 'NEON_API_KEY', v: 'napi_falsa_valida' },
    { k: 'CLOUDFLARE_API_TOKEN', v: 'cf_falso_invalido' },
    { k: 'CLOUDFLARE_ACCOUNT_ID', v: 'a'.repeat(32) },
    { k: 'Backups', v: 'C:\\Bak' },
  ],
  'uri-kaiross-kaiross': [
    { k: 'ADMIN_TOKEN', v: null }, { k: 'DATABASE_URL', v: null },
    { k: 'NEON_API_KEY', v: null }, { k: 'CLOUDFLARE_API_TOKEN', v: null },
    { k: 'CLOUDFLARE_ACCOUNT_ID', v: null }, { k: 'PASTA_BACKUP', v: null },
  ],
};

const escritas = [];
function sqlFalso(uri, query, params) {
  const q = query.toLowerCase();
  assert(!q.includes('delete'), 'nunca apaga: ' + query);
  assert(!q.includes('valor_criptografado'), 'nunca lê valor de segredo: ' + query);
  if (q.includes('information_schema.columns')) {
    const tabela = params[0];
    return Promise.resolve((COLUNAS[tabela] || []).map((c) => ({
      column_name: c, data_type: c === 'id' || c === 'id_projeto' ? 'integer'
        : c === 'configurada' ? 'boolean' : 'text' })));
  }
  if (q.startsWith('select * from projetos')) return Promise.resolve(PROJETOS_FONTE);
  if (q.startsWith('select id, nome from projetos'))
    return Promise.resolve(PROJETOS_FONTE.map((p) => ({ id: p.id, nome: p.nome })));
  for (const t of Object.keys(FILHOS))
    if (q.startsWith('select ') && q.includes('from "' + t + '"')) return Promise.resolve(FILHOS[t]);
  if (q.includes('from configurar')) return Promise.resolve(CONFIGURAR[uri] || []);
  if (q.includes('count(*)')) return Promise.resolve([{ n: 0 }]);
  escritas.push({ uri, query, params });
  return Promise.resolve([{ id: 1 }]);
}

const PROJETOS_NEON = [
  { id: 'small-lake-89211277', name: 'kaiross' },
  { id: 'wandering-firefly-35806766', name: 'vfp' },
  { id: 'dark-hall-52346207', name: 'motos' },
  { id: 'orange-king-06182268', name: 'teste-automacao-01' },
];
async function apiFalsa(metodo, caminho) {
  if (caminho.startsWith('/projects?')) return { projects: PROJETOS_NEON };
  if (caminho.endsWith('/branches')) return { branches: [{ id: 'br-1', name: 'main', primary: true }] };
  if (caminho.endsWith('/databases')) {
    const id = caminho.split('/')[2];
    const nome = id === 'wandering-firefly-35806766' ? 'vfp05'
      : id === 'small-lake-89211277' ? 'kaiross' : 'neondb';
    // kaiross tem kaiross+vfp05; a ferramenta pede pelo nome
    return { databases: id === 'small-lake-89211277'
      ? [{ name: 'kaiross', owner_name: 'neondb_owner' }, { name: 'vfp05', owner_name: 'neondb_owner' }]
      : [{ name: nome, owner_name: 'neondb_owner' }] };
  }
  if (caminho.includes('/connection_uri')) {
    const id = caminho.split('/')[2];
    const banco = new URLSearchParams(caminho.split('?')[1]).get('database_name');
    const dono = PROJETOS_NEON.find((p) => p.id === id).name;
    return { uri: 'uri-' + dono + (banco === 'neondb' ? '' : '-' + banco) };
  }
  throw new Error('caminho inesperado ' + caminho);
}

(async () => {
  const linhas = [];
  const r = await executar({}, {
    neonApi: apiFalsa,
    sqlImpl: sqlFalso,
    validarChave: async (nome, valor) =>
      nome === 'NEON_API_KEY' ? valor === 'napi_falsa_valida'
      : nome === 'CLOUDFLARE_API_TOKEN' ? false
      : /^[0-9a-f]{32}$/i.test(valor),
    log: (s) => linhas.push(s),
  });
  const texto = linhas.join('\n');
  for (const segredo of ['token-falso', 'napi_falsa', 'cf_falso', 'uri-antiga'])
    assert(!texto.includes(segredo), 'log vazou valor: ' + segredo);
  // replicação: escrita na cópia, sem Exemplo/Teste nos parâmetros
  const naCopia = escritas.filter((e) => e.uri === 'uri-vfp-vfp05' &&
    (e.query.startsWith('update "') || e.query.startsWith('insert into "')));
  assert(naCopia.length >= 8, 'lote na cópia: ' + naCopia.length);
  const paramsCopia = JSON.stringify(naCopia.map((e) => e.params));
  assert(!paramsCopia.includes('Exemplo 01'), 'Exemplo não é tocado');
  assert(!paramsCopia.includes('Teste Automacao'), 'Teste não é replicado');
  // configurar do kaiross: upsert único, A gerado cifrado, C copiada cifrada, D ausente
  const upKaiross = escritas.filter((e) => e.uri === 'uri-kaiross-kaiross' &&
    e.query.includes('insert into configurar'));
  assert.strictEqual(upKaiross.length, 1, 'um upsert em lote no kaiross');
  const pares = {};
  const p = upKaiross[0].params;
  for (let i = 0; i < p.length; i += 2) pares[p[i]] = p[i + 1];
  assert(String(pares.ADMIN_TOKEN).startsWith('enc:v1:'), 'A gerado e cifrado');
  assert(String(pares.DATABASE_URL).startsWith('enc:v1:'), 'B cifrado');
  assert(String(pares.NEON_API_KEY).startsWith('enc:v1:'), 'C copiada cifrada');
  assert(!('CLOUDFLARE_API_TOKEN' in pares) || pares.CLOUDFLARE_API_TOKEN === null,
    'D inválido não é copiado');
  assert(pares.PASTA_BACKUP && pares.PASTA_BACKUP.endsWith('backups'), 'F padrão');
  assert(r.vazios.some((v) => v.includes('kaiross') && v.includes('CLOUDFLARE_API_TOKEN')),
    'D do kaiross listado como vazio');
  // vfp: B corrigido, F antigo respeitado (sem PASTA_BACKUP novo)
  const upVfp = escritas.filter((e) => e.uri === 'uri-vfp-vfp05' &&
    e.query.includes('insert into configurar'));
  assert.strictEqual(upVfp.length, 1, 'um upsert no vfp');
  const paresVfp = {};
  const pv = upVfp[0].params;
  for (let i = 0; i < pv.length; i += 2) paresVfp[pv[i]] = pv[i + 1];
  assert(String(paresVfp.DATABASE_URL).startsWith('enc:v1:'), 'B do vfp corrigido e cifrado');
  assert(!('PASTA_BACKUP' in paresVfp), 'Backups antigo conta como F');
  assert(!('ADMIN_TOKEN' in paresVfp), 'A existente não é regenerado');
  assert.strictEqual(r.estados.vfp.dInvalido, true, 'D do vfp marcado inválido');
  assert.strictEqual(r.estados.kaiross.NEON_API_KEY, true);
  assert.strictEqual(r.estados.kaiross.CLOUDFLARE_API_TOKEN, false);
  console.log('teste-replicar: OK (' + escritas.length + ' escritas em lote simuladas)');
})().catch((e) => { console.error(e); process.exit(1); });
