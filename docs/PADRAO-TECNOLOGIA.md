# Padrão de tecnologia — projetos do Renato

Adotado em 20/12/2026, depois de comparar as tecnologias dos 31
repositórios da conta linkportal no GitHub.

## Stack padrão

| Camada | Tecnologia | Por quê |
|---|---|---|
| Frente (telas) | React 19 + TypeScript + Vite + Tailwind CSS | Componentes reutilizáveis, tipagem evita erro, padrão de mercado. É a base do Motos02. |
| Rotas | React Router | Páginas do Admin e da loja sem recarregar. |
| Servidor/API | Node.js (funções serverless na Vercel) | Mesmo idioma da frente, publica grátis, escala sozinho. |
| Banco de dados | Neon (PostgreSQL) | Já funciona no Kaiross; grátis para começar, cresce sem migrar. |
| Pagamento Brasil | Asaas | Pix + cartão + split entre vendedores, sem mensalidade. |
| Pagamento internacional | Stripe | Só se vender para fora do Brasil. |
| Publicação | GitHub (código) + Vercel (site e API) | Deploy automático a cada commit na main. |
| Ícones/gráficos | Lucide / Recharts | Os mesmos do Motos02. |
| Framework de objetos | `src/framework/` (Projeto, Conexao, Tabela, Relacao, Grid, Tela, Abas, Impressao, controles) | Orientação a objetos com telas centradas em tabelas, como Visual FoxPro/dBASE/Clipper. Ver `docs/OBJETOS.md`. |
| Rodar local como serviço | PM2 (`pm2-template/`) + auto-start (`auto-start/`) + watchdog (`watchdog/`) | Sobe no logon, reinicia se cair, vigia `/api/health`. Mesma estrutura da pasta `_Template-padrão` do Renato. |

## Regras

1. **Segredo nunca vai para o código nem para o chat.** `DATABASE_URL` e
   chaves de API ficam no `.env` local e nas variáveis de ambiente da
   Vercel. No GitHub só entra `.env.example` com placeholders.
2. **Leitura pública, escrita só do Admin autenticado.** A vitrine lê
   produtos sem login; cadastrar/alterar exige token do Admin
   (`ADMIN_TOKEN` nas variáveis da Vercel/.env, enviado no header
   `Authorization: Bearer ...`). Visitante sem token não grava nada.
3. **Um projeto, um repositório** na conta linkportal, com README
   explicando como rodar local e como publicar.
4. **Local primeiro:** todo projeto roda na máquina do Renato
   (`npm run dev`) antes de ir para a Vercel.
5. Nada de comprar, assinar plano ou contratar serviço sem aprovação
   do Renato.

## Estrutura de pastas do padrão

Espelha a pasta `C:\Dados\OneDrive\Codigo\MeuCodigo\_Template-padrão`
do Renato — os módulos abaixo **já existem lá** e são reaproveitados/
atualizados a partir dela, nunca substituídos sem comparar:

- `framework/` — scripts de ligar/desligar/status do app local
  (start.bat/.vbs, stop.bat, status.bat). O código dos objetos fica em
  `src/framework/`.
- `auto-start/` — tarefa agendada no logon + firewall da porta.
- `pm2-template/` — PM2: ecosystem, serviço, logs.
- `watchdog/` — vigia `/api/health` e reinicia se cair.
- `github/` — notas de publicação; repositório modelo:
  `linkportal/Template-padrao`.

## Projetos existentes

- **Motos02** — já está no padrão de frente (React/TS/Vite/Tailwind),
  roda local na máquina do Renato na porta 3050 usando a mesma base
  Neon; tem `ecosystem.config.cjs` (PM2).
- **Kaiross01** — Node puro sem dependências + Neon, rodando local na
  porta 3400. Continua assim enquanto funciona; migra a frente para
  React quando o Admin de arquivo único começar a atrapalhar.
- **InvistaTop e HTML simples** — legado, não usar como base nova.
- **Vue, Python, Java** — só para estudo ou script pontual.
