// Objeto Espacos — onde o código de um projeto mora.
// (Renato escreveu "espaces": é o espaço de código do projeto.)
// Modelagem inicial (23/12/2026): tabelas detalhamos depois.
'use strict';

const Espacos = {
  nome: 'Espacos',
  tipo: 'estrutura',
  campos: {
    idProjeto: 'projeto dono deste espaço',
    repositorio: 'GitHub dono/repo, quando existe',
    branch: 'branch principal (main por padrão)',
    pastaLocal: 'pasta na máquina do Renato, quando existe',
    space: 'Space do Muse do projeto, quando existe',
    observacao: 'ex.: código só no GitHub, máquina local sem continuidade',
  },
  metodos: {
    // TODO detalhar: conferir se repo/pasta existem e última atualização.
    async conferir() { throw new Error('Espacos.conferir: detalhar depois'); },
    // TODO detalhar: listar espaços de código de um projeto.
    async listar() { throw new Error('Espacos.listar: detalhar depois'); },
  },
};
module.exports = Espacos;
