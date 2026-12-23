// Objeto Deploy — onde o site de um projeto está no ar e como publica.
// Modelagem inicial (23/12/2026): tabelas detalhamos depois, aos poucos.
// Um Deploy pertence a um Projeto (tabela projetos do VFP05).
'use strict';

const Deploy = {
  nome: 'Deploy',
  tipo: 'estrutura',
  // Campos previstos (a detalhar na tabela depois)
  campos: {
    idProjeto: 'projeto dono deste deploy',
    plataforma: 'cloudflare-worker | cloudflare-pages | github-pages | docker-local | outro',
    url: 'endereço público do site no ar',
    versaoPublicada: 'versão que está no ar',
    healthUrl: 'endereço de conferência (/api/health, /api/versao)',
    comandoPublicar: 'como publica (botão Atualizar a versão, push, etc.)',
    publicadoEm: 'data/hora da última publicação',
  },
  metodos: {
    // TODO detalhar: conferir health/versão ao vivo e gravar o estado.
    async conferir() { throw new Error('Deploy.conferir: detalhar depois'); },
    // TODO detalhar: publicar usando Segredos (token da plataforma), nunca valor no chat.
    async publicar() { throw new Error('Deploy.publicar: detalhar depois'); },
    // TODO detalhar: listar deploys de um projeto.
    async listar() { throw new Error('Deploy.listar: detalhar depois'); },
  },
};
module.exports = Deploy;
