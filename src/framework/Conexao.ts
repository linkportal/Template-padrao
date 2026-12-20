// Conexao: cliente da API (Node/Vercel) que fala com a Neon.
// O navegador NUNCA recebe a DATABASE_URL; quem guarda a senha e a API.
// Leitura e publica; escrita exige token do Admin (guardado na sessao).
export class Conexao {
  readonly apiBase: string

  constructor(apiBase?: string) {
    this.apiBase = apiBase ??
      (typeof location !== 'undefined' && location.hostname.endsWith('github.io')
        ? `https://${location.hostname.split('.')[0]}.vercel.app/api`
        : '/api')
  }

  get tokenAdmin(): string | null {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('admin-token') : null
  }

  entrarAdmin(token: string) { sessionStorage.setItem('admin-token', token) }
  sairAdmin() { sessionStorage.removeItem('admin-token') }
  get adminLogado(): boolean { return !!this.tokenAdmin }

  async get<T>(recurso: string): Promise<T> {
    const r = await fetch(`${this.apiBase}/${recurso}`)
    if (!r.ok) throw new Error(`GET ${recurso}: ${r.status}`)
    return r.json() as Promise<T>
  }

  async post<T>(recurso: string, dados: unknown): Promise<T> {
    return this.enviar<T>('POST', recurso, dados)
  }

  async put<T>(recurso: string, dados: unknown): Promise<T> {
    return this.enviar<T>('PUT', recurso, dados)
  }

  async delete<T>(recurso: string): Promise<T> {
    return this.enviar<T>('DELETE', recurso)
  }

  private async enviar<T>(metodo: string, recurso: string, dados?: unknown): Promise<T> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (this.tokenAdmin) headers.Authorization = `Bearer ${this.tokenAdmin}`
    const r = await fetch(`${this.apiBase}/${recurso}`, {
      method: metodo, headers,
      body: dados === undefined ? undefined : JSON.stringify(dados),
    })
    if (r.status === 401) throw new Error('Admin nao autenticado: informe o token do Admin')
    if (!r.ok) throw new Error(`${metodo} ${recurso}: ${r.status}`)
    return r.json() as Promise<T>
  }

  async saude(): Promise<{ ok: boolean; database: string }> {
    return this.get('health')
  }
}
