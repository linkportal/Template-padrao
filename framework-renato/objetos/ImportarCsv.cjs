// Objeto ImportarCsv — trazido do estudo de objetos do Motos
// (Motos03/src/components/feature/ImportCsvModal.tsx + utils/csv.ts):
// escolher arquivo, prévia, conferir colunas obrigatórias, importar
// e resumo criado/atualizado/erros. Correções ao portar: separador
// automático (, ou ; do Excel brasileiro; o original só aceitava ,),
// modelo de planilha com TODAS as colunas (o original saía só com a
// primeira) e bloqueio quando falta coluna obrigatória.
// Métodos puros aqui; visual no VFP05 (executarImportarCsv).
'use strict';

const PADRAO = {
  titulo: 'Importar CSV', fonteDados: '', tabela: '',
  separador: 'auto', // auto | , | ;
  colunas: [], // nomes esperados; vazio = colunas da tabela
};

function detectarSeparador(texto) {
  const primeira = String(texto || '').split(/\r?\n/)[0] || '';
  const virgulas = (primeira.match(/,/g) || []).length;
  const pontos = (primeira.match(/;/g) || []).length;
  return pontos > virgulas ? ';' : ',';
}

// Parse com aspas e escape "" (igual ao utils/csv.ts do Motos),
// removendo BOM e ignorando linhas vazias. 1ª linha = cabeçalho.
function parseCsv(texto, separador) {
  const bruto = String(texto || '').replace(/^﻿/, '');
  const sep = !separador || separador === 'auto'
    ? detectarSeparador(bruto) : separador;
  const linhasBrutas = [];
  let linha = [], campo = '', dentroAspas = false;
  for (let i = 0; i < bruto.length; i++) {
    const c = bruto[i];
    if (dentroAspas) {
      if (c === '"' && bruto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') dentroAspas = false;
      else campo += c;
    } else if (c === '"') dentroAspas = true;
    else if (c === sep) { linha.push(campo.trim()); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && bruto[i + 1] === '\n') i++;
      linha.push(campo.trim()); campo = '';
      if (linha.some((v) => v !== '')) linhasBrutas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo.trim());
  if (linha.some((v) => v !== '')) linhasBrutas.push(linha);
  if (!linhasBrutas.length) return { cabecalho: [], linhas: [], separador: sep };
  const cabecalho = linhasBrutas[0];
  const linhas = linhasBrutas.slice(1).map((valores) => {
    const registro = {};
    cabecalho.forEach((nome, i) => { registro[nome] = valores[i] ?? ''; });
    return registro;
  });
  return { cabecalho, linhas, separador: sep };
}

const ImportarCsv = {
  nome: 'ImportarCsv', tipo: 'dados', tabela: '',
  atributosPadrao: PADRAO,
  metodos: {
    detectarSeparador, parseCsv,
    // Casa o cabeçalho do arquivo com as colunas da tabela
    // (sem diferenciar maiúsculas/espaços/underscore).
    mapearColunas(cabecalho, colunasTabela) {
      const chave = (s) => String(s || '').trim().toLowerCase()
        .replace(/[\s_]+/g, '_');
      const mapa = {};
      for (const nome of cabecalho || []) {
        const achada = (colunasTabela || []).find((c) => chave(c) === chave(nome));
        if (achada) mapa[nome] = achada;
      }
      return mapa;
    },
    // Colunas obrigatórias ausentes no arquivo (bloqueia importar).
    faltando(cabecalho, obrigatorias) {
      const presentes = new Set((cabecalho || []).map((c) =>
        String(c).trim().toLowerCase()));
      return (obrigatorias || []).filter((c) =>
        !presentes.has(String(c).trim().toLowerCase()));
    },
    // Modelo de planilha: cabeçalho + 1 linha de exemplo, todas as
    // colunas (correção do bug do original).
    modeloCsv(colunas, exemplos) {
      const cols = colunas || [];
      const exemplo = cols.map((c) =>
        (exemplos && exemplos[c]) || '');
      const escapar = (v) => /[",;\n]/.test(String(v))
        ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);
      return cols.map(escapar).join(';') + '\n' +
        exemplo.map(escapar).join(';') + '\n';
    },
    // Número brasileiro: "1.234,56", "R$ 99,90" -> 1234.56 / 99.9
    numeroBr(valor) {
      const texto = String(valor ?? '').replace(/R\$\s?/g, '').trim();
      if (!texto) return null;
      const normalizado = texto.includes(',')
        ? texto.replace(/\./g, '').replace(',', '.') : texto;
      const n = Number(normalizado);
      return Number.isFinite(n) ? n : null;
    },
  },
};

module.exports = ImportarCsv;
