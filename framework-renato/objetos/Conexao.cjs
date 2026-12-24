// Objeto Conexao — informações do banco de dados de um projeto.
// Tabela `conexao`, ligada a projetos (id_projeto): um projeto Neon
// por projeto, cada um com sua tabela configurar. A connection string
// NÃO mora aqui: é segredo (objeto Segredos). Métodos reais: CRUD
// validado + testar (SELECT 1 pela função sql do projeto) +
// listarTabelas (só nomes e contagens, nunca valores de segredo).
'use strict';
const { criarCrud, erro } = require('./_crud.cjs');

const def = {
  nome: 'Conexao', tipo: 'dados', tabela: 'conexao',
  campos: {
    provedor: { obrigatorio: true, descricao: 'neon-postgres (padrão) | supabase (legado) | outro' },
    projeto_neon: { descricao: 'nome/id do projeto no Neon' },
    banco_dados: { descricao: 'nome do banco dentro do projeto' },
    branch: { descricao: 'branch do Neon (produção por padrão)' },
    timeout_ms: { tipo: 'inteiro', min: 100, max: 120000, descricao: 'tempo máximo de espera da consulta' },
    observacao: { descricao: 'nota livre (ex.: site ainda aponta para o banco antigo)' },
  },
};
const crud = criarCrud(def);

const Conexao = {
  nome: def.nome, tipo: def.tipo, tabela: def.tabela,
  campos: Object.fromEntries(Object.entries(def.campos).map(([k, v]) => [k, v.descricao])),
  validar: (dados, parcial) => crud.validar(dados, parcial),
  metodos: {
    listar: (sql, idProjeto) => crud.listar(sql, idProjeto),
    obter: (sql, id) => crud.obter(sql, id),
    criar: (sql, dados) => crud.criar(sql, dados),
    atualizar: (sql, id, dados) => crud.atualizar(sql, id, dados),
    excluir: (sql, id) => crud.excluir(sql, id),
    // Testa a conexão do projeto: sql é a função já ligada ao banco
    // dele (montada com o segredo DATABASE_URL por dentro).
    async testar(sqlBanco) {
      if (typeof sqlBanco !== 'function')
        throw erro(400, 'testar precisa da função sql ligada ao banco do projeto.');
      const inicio = Date.now();
      await sqlBanco('SELECT 1 AS ok', []);
      return { ok: true, ms: Date.now() - inicio };
    },
    // Tabelas e contagens do banco (só nomes/números). Tabelas de
    // segredo aparecem só pelo nome, sem contagem de valores.
    async listarTabelas(sqlBanco) {
      if (typeof sqlBanco !== 'function')
        throw erro(400, 'listarTabelas precisa da função sql ligada ao banco do projeto.');
      const rows = await sqlBanco(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public' " +
        "AND table_type='BASE TABLE' ORDER BY table_name", []);
      const saida = [];
      for (const r of rows) {
        const nome = r.table_name;
        if (!/^[a-z_][a-z0-9_]*$/.test(nome)) continue;
        if (['configuracoes', 'configurar', 'segredos'].includes(nome)) {
          saida.push({ tabela: nome, registros: null, segredo: true });
          continue;
        }
        const c = await sqlBanco('SELECT count(*)::int AS n FROM "' + nome + '"', []);
        saida.push({ tabela: nome, registros: c.length ? c[0].n : 0 });
      }
      return saida;
    },
  },
};
module.exports = Conexao;
