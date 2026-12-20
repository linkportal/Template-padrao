// Produtos: leitura publica (vitrine), escrita somente Admin autenticado.
// GET  -> qualquer visitante le o catalogo.
// POST -> exige header Authorization: Bearer <ADMIN_TOKEN> (variavel da Vercel/.env).
// Assim o Admin altera de qualquer lugar, mas visitante sem token nao grava nada.
async function neonSql(query: string, params: any[] = []) {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL nao configurada')
  const host = new URL(url).hostname.replace('-pooler', '')
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Neon-Connection-String': url },
    body: JSON.stringify({ query, params }),
  })
  if (!r.ok) throw new Error('Neon SQL ' + r.status)
  return (await r.json()).rows ?? []
}
export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.status(204).end()
  try {
    if (req.method === 'GET') {
      const rows = await neonSql('select * from products where active = true order by id limit 100')
      return res.status(200).json(rows)
    }
    if (req.method === 'POST') {
      const token = process.env.ADMIN_TOKEN
      if (!token || req.headers.authorization !== `Bearer ${token}`) {
        return res.status(401).json({ error: 'Admin nao autenticado' })
      }
      const item = req.body ?? {}
      const rows = await neonSql(
        `insert into products (name, price_cents, stock, origin)
         values ($1, $2, $3, $4) returning *`,
        [item.name, Math.round((item.price ?? 0) * 100), item.stock ?? 0, item.origin ?? 'national'])
      return res.status(201).json(rows[0])
    }
    return res.status(405).json({ error: 'metodo nao permitido' })
  } catch (e: any) {
    return res.status(502).json({ error: 'falha na Neon: ' + e.message })
  }
}
