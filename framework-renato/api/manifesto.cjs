// Manifesto de arquivos por hash SHA-256 — base do botão único
// "Atualizar a versão" (padrão Kaiross01, genérico CLI/nuvem/desktop/app).
// Comparar só o número da versão não basta: os dois lados podem estar na
// mesma versão com arquivos diferentes.
'use strict';
const crypto = require('crypto');

function hashConteudo(conteudo) {
  return crypto.createHash('sha256').update(conteudo).digest('hex');
}

// arquivos: [{ caminho, conteudo(Buffer|string), modificadoEm? }]
function montarManifesto(versao, arquivos) {
  return {
    versao,
    arquivos: arquivos.map((a) => ({
      arquivo: a.caminho,
      tamanho: Buffer.byteLength(a.conteudo),
      hash: hashConteudo(a.conteudo),
      modificadoEm: a.modificadoEm || null,
    })).sort((x, y) => x.arquivo.localeCompare(y.arquivo)),
  };
}

// Compara local x nuvem usando o registro da última sincronização
// (hashes combinados). Sem registro, arquivo diferente = conflito.
// Retorna { baixar:[], publicar:[], conflitos:[], iguais:[] }.
function compararManifestos(local, nuvem, ultimaSincronizacao) {
  const mapa = (m) => new Map((m.arquivos || []).map((a) => [a.arquivo, a.hash]));
  const L = mapa(local); const N = mapa(nuvem);
  const base = ultimaSincronizacao || {};
  const r = { baixar: [], publicar: [], conflitos: [], iguais: [] };
  for (const caminho of new Set([...L.keys(), ...N.keys()])) {
    const l = L.get(caminho); const n = N.get(caminho); const b = base[caminho];
    if (l === n) { r.iguais.push(caminho); continue; }
    if (b !== undefined && l === b) r.baixar.push(caminho);        // só a nuvem mudou
    else if (b !== undefined && n === b) r.publicar.push(caminho); // só o local mudou
    else r.conflitos.push(caminho); // mudou dos dois lados: nunca sobrescrever em silêncio
  }
  return r;
}

module.exports = { hashConteudo, montarManifesto, compararManifestos };
