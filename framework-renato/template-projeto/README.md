# Projeto novo — padrão Renato

**Projeto novo nasce completo, sem cartão de pendências.** Um comando
do framework-renato faz tudo pelas conexões autorizadas:

```bash
node ferramentas/criar-projeto.cjs "Nome do Projeto"
```

Ele cria/localiza o projeto Neon próprio e o banco, preenche a tabela
`configurar` A–F (gera o gerável, copia o válido da configurar
padrão), cria a pasta e o repo GitHub, publica o Worker no Cloudflare
com os secrets aplicados sem expor valor, e registra o projeto + os 4
objetos (Deploy, Conexao, Espacos, Segredos) no VFP05. Renato só
desenha sistemas/projetos — não caça chave, não cadastra nada na mão,
não recebe cartão para preencher.

Esta pasta é o template: site simples + Admin de Configurações, com
o framework embutido em `api/` (`nucleo`, `configurar`, `neon`,
`servidor-framework`), para o repo do projeto ser autossuficiente.

## Chaves A–F (tabela `configurar` deste projeto)

- A) `ADMIN_TOKEN` — gerado pela automação, guardado criptografado.
- B) `DATABASE_URL` — banco Neon novo deste projeto, criptografada.
- C) `NEON_API_KEY` — copiada da configurar padrão se válida.
- D) `CLOUDFLARE_API_TOKEN` — copiada só se válida; inválida não é
  copiada e não trava nada (quem publica é o conector autorizado).
- E) `CLOUDFLARE_ACCOUNT_ID` — copiada da configurar padrão.
- F) `PASTA_BACKUP` — padrão `<pasta>/backups`.

A tela do Admin (`/admin`) mostra só “configurada / não configurada”,
nunca o valor; cada chave tem sua caixa, seu Salvar e seu “Onde
pegar”, para troca manual quando o Renato quiser. Valor nunca vai
para o chat nem para arquivo do repo.

## Rodar local

`node api/servidor.cjs` e abrir `http://localhost:3400/admin`
(`DATABASE_URL`/`ADMIN_TOKEN` vêm do ambiente).
