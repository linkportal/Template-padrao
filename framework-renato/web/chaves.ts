/**
 * Tela de chaves — padrão Renato:
 * - UMA chave por vez: cada chave tem sua caixa de texto e seu botão
 *   Salvar próprio. Nada de botão "salvar tudo" — ele copia e salva
 *   cada uma, uma de cada vez.
 * - Rótulo em português simples dizendo o que é e onde fica guardada,
 *   com letra de referência: A), B), C)…
 * - Cada chave tem o lembrete "Onde pegar" com o caminho/link.
 * - A tela mostra só "configurada / não configurada", NUNCA o valor.
 * - Chave nunca vai para o chat; quem digita é o Renato, na tela.
 */

export interface DefinicaoChave {
  /** Letra de referência na tela: 'A', 'B', 'C'… */
  letra: string;
  /** Nome técnico guardado no banco/secret, ex.: 'DATABASE_URL'. */
  nome: string;
  /** Rótulo em português simples: o que é + onde fica guardada. */
  rotulo: string;
  /** Lembrete "Onde pegar": caminho na tela do serviço. */
  ondePegar: string;
  /** Link direto para a tela do serviço, quando existe. */
  linkOndePegar?: string;
}

/** Chaves que todo projeto do padrão usa, já com o "Onde pegar". */
export const CHAVES_PADRAO: DefinicaoChave[] = [
  {
    letra: 'A',
    nome: 'ADMIN_TOKEN',
    rotulo: 'Token do Admin — a senha que libera gravar dados; fica guardada como segredo no servidor (Cloudflare), nunca aparece na tela',
    ondePegar: 'Você inventa um token forte e cadastra em Cloudflare → Workers & Pages → seu projeto → Settings → Variables and Secrets → Add → Secret',
  },
  {
    letra: 'B',
    nome: 'DATABASE_URL',
    rotulo: 'Endereço do banco de dados Neon deste projeto — fica guardado como segredo no servidor (Cloudflare)',
    ondePegar: 'Neon → seu projeto → Connect → escolher o banco deste projeto → copiar a connection string',
    linkOndePegar: 'https://console.neon.tech',
  },
  {
    letra: 'C',
    nome: 'NEON_API_KEY',
    rotulo: 'Chave da conta Neon — serve para criar/alterar bancos e tabelas; fica guardada criptografada no banco, na tabela de configurações',
    ondePegar: 'Neon → Account settings → API keys → Create new API key',
    linkOndePegar: 'https://console.neon.tech',
  },
  {
    letra: 'D',
    nome: 'CLOUDFLARE_API_TOKEN',
    rotulo: 'Chave da conta Cloudflare — serve para publicar o site/API; fica guardada criptografada no banco, na tabela de configurações',
    ondePegar: 'Cloudflare → My Profile → API Tokens → Create Token',
    linkOndePegar: 'https://dash.cloudflare.com/profile/api-tokens',
  },
  {
    letra: 'E',
    nome: 'CLOUDFLARE_ACCOUNT_ID',
    rotulo: 'Número da conta Cloudflare — não é senha, só identifica a conta; fica guardado na tabela de configurações',
    ondePegar: 'Cloudflare → Workers & Pages → coluna da direita mostra o Account ID',
    linkOndePegar: 'https://dash.cloudflare.com',
  },
];

/** Estado que a tela recebe do servidor: só configurada ou não. */
export interface EstadoChave {
  nome: string;
  configurada: boolean;
}
