# Template padrão — projetos do Renato

Base adotada em 20/12/2026 (ver `docs/PADRAO-TECNOLOGIA.md`):
React + TypeScript + Vite + Tailwind na frente, API Node na Vercel,
banco Neon (PostgreSQL) e Asaas para Pix/cartão no Brasil.

Além da stack, o padrão é de **objetos e telas centrados em tabelas**,
como Visual FoxPro/dBASE/Clipper: `src/framework/` traz Projeto,
Conexao, Tabela (cursor), Relacao (mestre-escravo), GridSimples,
GridMestreEscravo, TelaSimples, Abas, ImpressaoDocumento e os controles
Botao, CaixaTexto, CaixaEscrita, CaixaSelecao e Rotulo.
Mapeamento completo em `docs/OBJETOS.md`.

## Estrutura (espelha a pasta `_Template-padrão` do Renato)

Os módulos `framework/`, `auto-start/`, `pm2-template/`, `watchdog/` e
`github/` já existem em
`C:\Dados\OneDrive\Codigo\MeuCodigo\_Template-padrão` e são
reaproveitados/atualizados a partir de lá — não substituir sem comparar.

- `src/framework/` — código dos objetos (TypeScript + React)
- `framework/` — start/stop/status do app local
- `auto-start/` — tarefa agendada no logon + firewall da porta
- `pm2-template/` — PM2 (ecosystem, serviço, logs)
- `watchdog/` — vigia `/api/health` a cada minuto e reinicia se cair
- `github/` — notas de publicação (modelo: `linkportal/Template-padrao`)
- `start.bat` — reinicia só o app (PM2 ou tarefa), sem reiniciar o PC

Porta configurável pela variável `PORT`, padrão **3400**.

## Rodar local (porta 3400)

```bash
npm install
npm run dev
```

Abre em http://localhost:3400

## Começar um projeto novo a partir daqui

1. Copie esta pasta com o nome do projeto e troque `name` no `package.json` e o título no `index.html`.
2. Crie o banco na Neon. Copie `.env.example` para `.env` e cole a connection string depois de `DATABASE_URL=`. Defina também um `ADMIN_TOKEN` longo e aleatório.
3. Crie um repositório novo no GitHub e suba o código (o `.gitignore` já barra o `.env`).
4. Importe o repositório na Vercel e cadastre `DATABASE_URL`, `ADMIN_TOKEN` (e depois `ASAAS_API_KEY`) nas variáveis de ambiente do projeto.
5. Confira `https://SEU-PROJETO.vercel.app/api/health` — tem que responder `"database":"neon"`.
6. Para rodar como serviço na máquina: `pm2-template\setup.bat`, `auto-start\setup.bat` e `watchdog\install-watchdog.bat` (administrador).

## Regras que já vêm prontas

- **Leitura pública, escrita só do Admin autenticado:** GET de produtos
  é público; POST exige `Authorization: Bearer <ADMIN_TOKEN>` (401 sem
  token). O Admin altera de qualquer lugar; visitante não grava nada.
- Segredo fora do código: só `.env.example` com placeholders vai para o GitHub.
- Pagamento começa em sandbox do Asaas; produção só com aprovação do Renato.
