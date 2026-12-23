// Objeto Conexao — informações do banco de dados de um projeto.
// Já existia na paleta do VFP05; aqui ganha os campos do padrão novo:
// um projeto Neon por projeto, cada um com sua tabela configurar.
// A connection string NÃO mora aqui: é segredo (objeto Segredos).
'use strict';

const Conexao = {
  nome: 'Conexao',
  tipo: 'dados',
  campos: {
    idProjeto: 'projeto dono desta conexão',
    provedor: 'neon-postgres (padrão) | supabase (legado) | outro',
    projetoNeon: 'nome/id do projeto no Neon',
    bancoDados: 'nome do banco dentro do projeto',
    branch: 'branch do Neon (produção por padrão)',
    timeoutMs: 'tempo máximo de espera da consulta',
  },
  metodos: {
    // TODO detalhar: abrir/testar/fechar usando o segredo DATABASE_URL.
    async testar() { throw new Error('Conexao.testar: detalhar depois'); },
    // TODO detalhar: listar tabelas e contagens (só nomes/números).
    async listarTabelas() { throw new Error('Conexao.listarTabelas: detalhar depois'); },
  },
};
module.exports = Conexao;
