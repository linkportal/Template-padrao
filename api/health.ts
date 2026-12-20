// Função serverless da Vercel. A DATABASE_URL fica nas variáveis da Vercel, nunca no código.
export default function handler(_req: any, res: any) {
  res.status(200).json({ ok: true, database: process.env.DATABASE_URL ? 'neon' : 'sem DATABASE_URL' })
}
