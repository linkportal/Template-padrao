// Objeto Segredos — chaves de um projeto, sempre criptografadas.
// Regras permanentes:
// - Valor guardado criptografado (AES-256-GCM) na tabela `segredos`,
//   ligada a projetos (id_projeto). Nenhum valor real neste arquivo.
// - A leitura mostra só "configurada/não configurada", NUNCA o valor:
//   as colunas de leitura nem incluem valor_criptografado.
// - Valor nunca passa pelo chat, cartão de aprovação, log ou arquivo.
// - Uso interno pelo sistema: conectar no banco, Aplicar nas
//   plataformas (gravar secrets no Cloudflare), etc. — sempre por
//   função injetada pelo projeto, que recebe o valor só em memória.
// - Salvar uma chave por vez, cada uma com seu "Onde pegar".
'use strict';
const crypto = require('crypto');
const { criarCrud, erro } = require('./_crud.cjs');

const def = {
  nome: 'Segredos', tipo: 'dados', tabela: 'segredos',
  campos: {
    chave: { obrigatorio: true, formato: /^[A-Z][A-Z0-9_]*$/,
      formatoErro: 'o nome da chave precisa ser como DATABASE_URL (maiúsculas, números e _).',
      descricao: 'nome da chave (ex.: DATABASE_URL, ADMIN_TOKEN)' },
    onde_pegar: { descricao: 'lembrete/link de onde a chave é gerada' },
  },
  // 'configurada' entra só como ESTADO (sim/não) para a automação de
  // projeto novo registrar que a chave foi preenchida na configurar
  // do próprio projeto — sem o valor passar pelo VFP05.
  camposExtras: ['valor', 'configurada'],
  // valor_criptografado NUNCA sai daqui.
  colunasLeitura: 'id, id_projeto, chave, onde_pegar, criptografado, configurada, criado_em, atualizado_em',
};
const crud = criarCrud(def);

// ---- criptografia AES-256-GCM (mesmo formato do VFP05) ----
// Chave interna do servidor (nunca pedida ao usuário, nunca exibida):
// derivada por PBKDF2 com salt por valor.
function derivarChave(salt, material) {
  return new Promise((resolve, reject) =>
    crypto.pbkdf2(material, salt, 100000, 32, 'sha256',
      (e, k) => e ? reject(e) : resolve(k)));
}
async function criptografar(texto, chaveInterna) {
  if (!chaveInterna) throw erro(503, 'chave interna do servidor não configurada: segredo não foi gravado.');
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const k = await derivarChave(salt, chaveInterna);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return JSON.stringify({ v: 1, salt: salt.toString('base64'),
    iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'),
    dados: dados.toString('base64') });
}
// Uso INTERNO apenas (conectar/aplicar): nunca devolver para tela/log.
async function descriptografar(valor, chaveInterna) {
  const j = JSON.parse(valor);
  const k = await derivarChave(Buffer.from(j.salt, 'base64'), chaveInterna);
  const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(j.iv, 'base64'));
  d.setAuthTag(Buffer.from(j.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(j.dados, 'base64')), d.final()]).toString('utf8');
}

const Segredos = {
  nome: def.nome, tipo: def.tipo, tabela: def.tabela,
  campos: { ...Object.fromEntries(Object.entries(def.campos).map(([k, v]) => [k, v.descricao])),
    configurada: 'sim/não — o valor nunca é exibido',
    atualizado_em: 'data/hora da última gravação' },
  validar: (dados, parcial) => crud.validar(dados, parcial),
  criptografar, descriptografar,
  metodos: {
    // Só nomes/estados: configurada ou não, nunca o valor.
    listarEstados: (sql, idProjeto) => crud.listar(sql, idProjeto),
    obterEstado: (sql, id) => crud.obter(sql, id),
    // Salva UMA chave por vez. Sem valor: registra só a estrutura
    // (configurada=false). Com valor: criptografa e marca configurada.
    async salvar(sql, dados, chaveInterna) {
      return crud.criar(sql, dados, async (valores, brutos) => {
        const valor = String((brutos && brutos.valor) || '').trim();
        valores.valor_criptografado = valor ? await criptografar(valor, chaveInterna) : null;
        valores.configurada = !!valor ||
          Boolean(brutos && brutos.configurada === true);
        valores.criptografado = true;
      });
    },
    async atualizar(sql, id, dados, chaveInterna) {
      return crud.atualizar(sql, id, dados, async (valores, brutos) => {
        const valor = String((brutos && brutos.valor) || '').trim();
        if (valor) {
          valores.valor_criptografado = await criptografar(valor, chaveInterna);
          valores.configurada = true;
          valores.criptografado = true;
        } else if (brutos && typeof brutos.configurada === 'boolean') {
          // Só o estado, sem valor: a chave mora na configurar do
          // projeto; aqui fica registrado que ela está preenchida.
          valores.configurada = brutos.configurada;
          valores.criptografado = true;
        }
      });
    },
    excluir: (sql, id) => crud.excluir(sql, id),
    // Aplicar nas plataformas: lê os valores por dentro (memória),
    // entrega para a função do projeto (ex.: gravar secrets no
    // Cloudflare) e devolve só os nomes aplicados.
    async aplicarNasPlataformas(sql, idProjeto, chaveInterna, aplicarFn) {
      if (typeof aplicarFn !== 'function')
        throw erro(400, 'aplicarNasPlataformas precisa da função do projeto (aplicarFn).');
      const rows = await sql(
        'SELECT chave, valor_criptografado FROM segredos ' +
        'WHERE id_projeto=$1 AND configurada=true ORDER BY chave', [Number(idProjeto)]);
      const valores = {};
      for (const r of rows)
        valores[r.chave] = await descriptografar(r.valor_criptografado, chaveInterna);
      const aplicados = await aplicarFn(valores);
      return { aplicados: Array.isArray(aplicados) ? aplicados : Object.keys(valores) };
    },
  },
};
module.exports = Segredos;
