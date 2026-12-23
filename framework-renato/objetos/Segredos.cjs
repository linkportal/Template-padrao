// Objeto Segredos — chaves de um projeto, sempre criptografadas.
// Regras permanentes:
// - Valor guardado criptografado (AES-256-GCM) na tabela configurar
//   do projeto Neon daquele projeto (ver api/configurar.cjs).
// - A tela mostra só "configurada/não configurada", NUNCA o valor.
// - Valor nunca passa pelo chat, cartão de aprovação, log ou arquivo.
// - Uso interno pelo sistema: conectar no banco, Aplicar nas
//   plataformas (gravar secrets no Cloudflare), etc.
// - Salvar uma chave por vez, cada uma com seu "Onde pegar".
// Modelagem inicial (23/12/2026): nenhum valor real entra aqui.
'use strict';

const Segredos = {
  nome: 'Segredos',
  tipo: 'dados',
  campos: {
    idProjeto: 'projeto dono do segredo',
    chave: 'nome da chave (ex.: DATABASE_URL, ADMIN_TOKEN)',
    ondePegar: 'lembrete/link de onde a chave é gerada',
    configurada: 'sim/não — o valor nunca é exibido',
    atualizadoEm: 'data/hora da última gravação',
  },
  metodos: {
    // TODO detalhar sobre api/configurar.cjs: salvar uma por vez.
    async salvar() { throw new Error('Segredos.salvar: detalhar depois'); },
    // TODO detalhar: listar só nomes/estados.
    async listarEstados() { throw new Error('Segredos.listarEstados: detalhar depois'); },
    // TODO detalhar: aplicar nas plataformas sem expor valor.
    async aplicarNasPlataformas() { throw new Error('Segredos.aplicarNasPlataformas: detalhar depois'); },
  },
};
module.exports = Segredos;
