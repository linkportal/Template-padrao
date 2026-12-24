// Objeto Espacos — onde o código de um projeto mora.
// (Renato escreveu "espaces": é o espaço de código do projeto.)
// Tabela `espacos`, ligada a projetos (id_projeto). Métodos reais:
// CRUD validado + conferir (formato do repo e, com fetch injetado,
// existência pública no GitHub; pasta local conferida com fs injetado).
'use strict';
const { criarCrud, erro } = require('./_crud.cjs');

const def = {
  nome: 'Espacos', tipo: 'estrutura', tabela: 'espacos',
  campos: {
    repositorio: { formato: /^[^\s/]+\/[^\s/]+$/, formatoErro: 'repositorio é dono/repo sem espaços (ex.: linkportal/Motos03).', descricao: 'GitHub dono/repo, quando existe' },
    branch: { descricao: 'branch principal (main por padrão)' },
    pasta_local: { descricao: 'pasta na máquina do Renato, quando existe' },
    space: { descricao: 'Space do Muse do projeto, quando existe' },
    pasta_backup: { descricao: 'pasta de backup do projeto (coluna backups do grid)' },
    observacao: { descricao: 'ex.: código só no GitHub, máquina local sem continuidade' },
  },
  validarExtra(valores, parcial) {
    if (!parcial && !valores.repositorio && !valores.pasta_local &&
        !valores.space && !valores.pasta_backup && !valores.observacao)
      throw erro(400, 'Espacos precisa de pelo menos um: repositorio, pasta_local, space, pasta_backup ou observacao.');
  },
};
const crud = criarCrud(def);

const Espacos = {
  nome: def.nome, tipo: def.tipo, tabela: def.tabela,
  campos: Object.fromEntries(Object.entries(def.campos).map(([k, v]) => [k, v.descricao])),
  validar: (dados, parcial) => crud.validar(dados, parcial),
  metodos: {
    listar: (sql, idProjeto) => crud.listar(sql, idProjeto),
    obter: (sql, id) => crud.obter(sql, id),
    criar: (sql, dados) => crud.criar(sql, dados),
    atualizar: (sql, id, dados) => crud.atualizar(sql, id, dados),
    excluir: (sql, id) => crud.excluir(sql, id),
    // Confere o que dá para conferir sem segredo: repo público no
    // GitHub (fetch injetado) e pasta local (fs injetado, só na
    // máquina). Devolve o estado, não grava nada.
    async conferir(sql, id, opcoes = {}) {
      const espaco = await crud.obter(sql, id);
      const resultado = { ...espaco, repoExiste: null, pastaExiste: null, detalhe: '' };
      if (espaco.repositorio && opcoes.fetchImpl) {
        try {
          const r = await opcoes.fetchImpl(
            'https://api.github.com/repos/' + espaco.repositorio,
            { headers: { Accept: 'application/vnd.github+json' } });
          resultado.repoExiste = r.ok;
          if (r.ok) {
            const j = await r.json().catch(() => ({}));
            resultado.detalhe = 'repo ' + (j.private ? 'privado' : 'público') +
              (j.pushed_at ? ', último push ' + j.pushed_at : '');
          } else resultado.detalhe = 'GitHub respondeu HTTP ' + r.status +
            ' (repo privado ou inexistente)';
        } catch (e) { resultado.detalhe = 'não conferiu o repo: ' + e.message; }
      }
      if (espaco.pasta_local && opcoes.fsImpl) {
        try { resultado.pastaExiste = opcoes.fsImpl.existsSync(espaco.pasta_local); }
        catch { resultado.pastaExiste = false; }
      }
      return resultado;
    },
  },
};
module.exports = Espacos;
