// Objeto Backup — onde ficam os backups de um projeto e o que entra.
// Tabela `backup`, ligada a projetos (id_projeto). 5º objeto inicial
// da tela do projeto (Conexão, Deploy, Espaços, Segredos, Backup):
// pode excluir se não for usar, duplicar se precisar de mais um
// (ex.: um para o código, outro para o banco).
// Métodos reais: CRUD validado + registrar (marca o último backup)
// + resumo (linha que alimenta a coluna `backups` do grid projetos).
'use strict';
const { criarCrud, erro } = require('./_crud.cjs');

const TIPOS = ['codigo', 'banco', 'codigo-e-banco'];

const def = {
  nome: 'Backup', tipo: 'estrutura', tabela: 'backup',
  campos: {
    pasta: { descricao: 'pasta onde o backup fica (ex.: C:\\Dados\\Backups\\meu-projeto)' },
    tipo_backup: { descricao: 'o que entra: codigo | banco | codigo-e-banco' },
    frequencia: { descricao: 'ex.: diária, semanal, manual' },
    ultimo_backup: { descricao: 'quando foi o último backup (texto/data)' },
    observacao: { descricao: 'nota livre' },
  },
  colunasLeitura: 'id, id_projeto, pasta, tipo_backup, frequencia, ultimo_backup, observacao, criado_em, atualizado_em',
};
const crud = criarCrud(def);

function validarTipo(dados) {
  if (dados && dados.tipo_backup !== undefined && dados.tipo_backup !== '' &&
      !TIPOS.includes(dados.tipo_backup))
    throw erro(400, 'tipo_backup precisa ser codigo, banco ou codigo-e-banco.');
  return dados;
}

const Backup = {
  nome: def.nome, tipo: def.tipo, tabela: def.tabela, tipos: TIPOS,
  campos: Object.fromEntries(Object.entries(def.campos).map(([k, v]) => [k, v.descricao])),
  validar: (dados, parcial) => crud.validar(validarTipo(dados), parcial),
  metodos: {
    listar: (sql, idProjeto) => crud.listar(sql, idProjeto),
    obter: (sql, id) => crud.obter(sql, id),
    criar: (sql, dados) => crud.criar(sql, validarTipo(dados)),
    atualizar: (sql, id, dados) => crud.atualizar(sql, id, validarTipo(dados)),
    excluir: (sql, id) => crud.excluir(sql, id),
    // Registra que um backup foi feito agora (ou na data informada).
    async registrar(sql, id, quando) {
      const atual = await crud.obter(sql, id);
      const marca = quando || new Date().toISOString();
      const atualizado = await crud.atualizar(sql, id, { ultimo_backup: marca });
      return { ...atualizado, anterior: atual.ultimo_backup || '' };
    },
    // Linha-resumo para a coluna `backups` da tabela projetos.
    resumo(registro) {
      if (!registro) return '';
      return [registro.pasta, registro.tipo_backup, registro.frequencia]
        .filter(Boolean).join(' · ');
    },
  },
};

module.exports = Backup;
