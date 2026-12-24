// Base comum dos objetos de estrutura (Deploy, Espacos, Conexao,
// Segredos): CRUD validado sobre uma função sql(query, params) -> linhas
// (a mesma do Neon HTTP, local e Worker). Cada objeto declara tabela,
// campos e regras; aqui ficam validação, SQL com colunas da lista
// fechada e erros claros em português. Sem dependências.
'use strict';

const erro = (status, msg) => Object.assign(new Error(msg), { status });

function criarCrud(def) {
  const campos = Object.keys(def.campos);
  const colunasLeitura = def.colunasLeitura ||
    ['id', 'id_projeto', ...campos, 'criado_em', 'atualizado_em'].join(', ');

  function validar(dadosBrutos, parcial) {
    const dados = (dadosBrutos && typeof dadosBrutos === 'object' &&
      !Array.isArray(dadosBrutos)) ? dadosBrutos : {};
    const extras = def.camposExtras || [];
    const desconhecidos = Object.keys(dados).filter((c) =>
      !['id_projeto', ...campos, ...extras].includes(c));
    if (desconhecidos.length)
      throw erro(400, 'campo(s) desconhecido(s) em ' + def.nome + ': ' +
        desconhecidos.join(', ') + '. Campos: id_projeto, ' + campos.join(', ') + '.');
    const valores = {};
    if (!parcial || dados.id_projeto !== undefined) {
      const idProjeto = Number(dados.id_projeto);
      if (!Number.isInteger(idProjeto) || idProjeto <= 0)
        throw erro(400, def.nome + ' precisa do id_projeto (número do projeto dono).');
      valores.id_projeto = idProjeto;
    }
    for (const campo of campos) {
      const regra = def.campos[campo];
      if (dados[campo] === undefined) {
        if (!parcial && regra.obrigatorio)
          throw erro(400, 'preencha o campo obrigatório de ' + def.nome + ': ' + campo + '.');
        continue;
      }
      if (regra.tipo === 'inteiro') {
        const n = Number(dados[campo]);
        if (!Number.isInteger(n) || n < (regra.min ?? 0) || n > (regra.max ?? 1e9))
          throw erro(400, campo + ' precisa ser um número inteiro entre ' +
            (regra.min ?? 0) + ' e ' + (regra.max ?? 1e9) + '.');
        valores[campo] = n;
        continue;
      }
      const texto = String(dados[campo] ?? '').trim();
      if (regra.obrigatorio && !texto)
        throw erro(400, 'preencha o campo obrigatório de ' + def.nome + ': ' + campo + '.');
      if (regra.formato && texto && !regra.formato.test(texto))
        throw erro(400, regra.formatoErro || ('formato inválido em ' + campo + ': "' + texto + '".'));
      valores[campo] = texto;
    }
    if (def.validarExtra) def.validarExtra(valores, parcial);
    return valores;
  }

  async function conferirProjeto(sql, idProjeto) {
    const rows = await sql('SELECT id, nome FROM projetos WHERE id=$1', [idProjeto]);
    if (!rows.length) throw erro(404, 'projeto não encontrado: ' + idProjeto);
    return rows[0];
  }

  function traduzirDuplicado(e, valores) {
    if (/duplicate|unique/i.test(e.message))
      return erro(409, 'já existe esse registro de ' + def.nome +
        (valores && valores.id_projeto ? ' para o projeto ' + valores.id_projeto : '') + '.');
    return e;
  }

  return {
    validar,
    async listar(sql, idProjeto) {
      if (idProjeto !== null && idProjeto !== undefined && idProjeto !== '') {
        const id = Number(idProjeto);
        if (!Number.isInteger(id) || id <= 0)
          throw erro(400, 'id_projeto precisa ser o número do projeto.');
        return sql('SELECT ' + colunasLeitura + ' FROM "' + def.tabela +
          '" WHERE id_projeto=$1 ORDER BY id', [id]);
      }
      return sql('SELECT ' + colunasLeitura + ' FROM "' + def.tabela +
        '" ORDER BY id_projeto, id');
    },
    async obter(sql, idBruto) {
      const id = Number(idBruto);
      if (!Number.isInteger(id) || id <= 0)
        throw erro(400, 'informe o id do registro de ' + def.nome + '.');
      const rows = await sql('SELECT ' + colunasLeitura + ' FROM "' + def.tabela +
        '" WHERE id=$1', [id]);
      if (!rows.length) throw erro(404, 'registro não encontrado em ' + def.tabela + ': id ' + id + '.');
      return rows[0];
    },
    async criar(sql, dadosBrutos, preparar) {
      const valores = validar(dadosBrutos, false);
      await conferirProjeto(sql, valores.id_projeto);
      if (preparar) await preparar(valores, dadosBrutos);
      const colunas = Object.keys(valores);
      try {
        const rows = await sql('INSERT INTO "' + def.tabela + '" (' +
          colunas.map((c) => '"' + c + '"').join(', ') + ') VALUES (' +
          colunas.map((c, i) => '$' + (i + 1)).join(', ') + ') RETURNING ' + colunasLeitura,
          colunas.map((c) => valores[c]));
        return rows[0];
      } catch (e) { throw traduzirDuplicado(e, valores); }
    },
    async atualizar(sql, idBruto, dadosBrutos, preparar) {
      const id = Number(idBruto);
      if (!Number.isInteger(id) || id <= 0)
        throw erro(400, 'informe o id do registro de ' + def.nome + '.');
      const valores = validar(dadosBrutos, true);
      if (valores.id_projeto !== undefined)
        await conferirProjeto(sql, valores.id_projeto);
      if (preparar) await preparar(valores, dadosBrutos);
      if (!Object.keys(valores).length)
        throw erro(400, 'nenhum campo para atualizar em ' + def.tabela + '.');
      const colunas = Object.keys(valores);
      const params = colunas.map((c) => valores[c]);
      params.push(id);
      let rows;
      try {
        rows = await sql('UPDATE "' + def.tabela + '" SET ' +
          colunas.map((c, i) => '"' + c + '"=$' + (i + 1)).join(', ') +
          ', atualizado_em=now() WHERE id=$' + params.length +
          ' RETURNING ' + colunasLeitura, params);
      } catch (e) { throw traduzirDuplicado(e, valores); }
      if (!rows.length)
        throw erro(404, 'registro não encontrado em ' + def.tabela + ': id ' + id + '.');
      return rows[0];
    },
    async excluir(sql, idBruto) {
      const id = Number(idBruto);
      if (!Number.isInteger(id) || id <= 0)
        throw erro(400, 'informe o id do registro de ' + def.nome + '.');
      const rows = await sql('DELETE FROM "' + def.tabela + '" WHERE id=$1 RETURNING id', [id]);
      if (!rows.length)
        throw erro(404, 'registro não encontrado em ' + def.tabela + ': id ' + id + '.');
      return { ok: true, tabela: def.tabela, id };
    },
  };
}

module.exports = { criarCrud, erro };
