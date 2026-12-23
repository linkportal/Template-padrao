# Projeto novo — padrão Renato

Todo projeto começa assim: **site simples + Admin de Configurações**,
um projeto Neon só dele, com a tabela `Configurar` dele. Você coloca
as chaves na tela do Admin; o sistema guarda na Configurar e faz os
cadastros nas plataformas sozinho. Chave nunca vai para o chat.

## Passo a passo

1. **Copiar esta pasta** e trocar o nome do projeto em
   `api/servidor.cjs` (`servico`, tabelas do negócio).
2. **Banco**: criar o projeto Neon deste sistema (um por projeto) —
   a tabela `Configurar` é criada sozinha na primeira gravação, se
   ainda não existir.
3. **Rodar local**: `node api/servidor.cjs` e abrir
   `http://localhost:3400/admin`.
4. **Preencher as chaves, uma por vez**, cada uma com seu Salvar:
   - A) `ADMIN_TOKEN` — você inventa; é a senha do Admin.
   - B) `DATABASE_URL` — Neon → projeto → Connect → copiar.
   - C) `NEON_API_KEY` — Neon → Account settings → API keys.
   - D) `CLOUDFLARE_API_TOKEN` — Cloudflare → My Profile → API
     Tokens → Create Token, permissão **Workers Scripts: Edit**.
   - E) `CLOUDFLARE_ACCOUNT_ID` — Cloudflare → Workers & Pages,
     coluna da direita.
   - F) `PASTA_BACKUP` — pasta de backup na sua máquina.
   A tela mostra só “configurada / não configurada”, nunca o valor.
   Depois que A é salva, a tela passa a pedir o token para abrir.
5. **Aplicar nas plataformas**: botão no fim da tela do Admin —
   grava `DATABASE_URL` e `ADMIN_TOKEN` como segredos do Worker no
   Cloudflare automaticamente, usando a chave D. Sem clicar lá.
6. **Publicar**: gerar o Worker pelo framework (`montarWorker`) e
   publicar; o site e o Admin vão junto.

## Regras

- Uma chave por vez, cada uma com seu Salvar e seu “Onde pegar”.
- Valor guardado criptografado na `Configurar` quando o servidor
  tem `CHAVE_INTERNA`; nunca exibido de volta.
- Erro fica fixo e copiável; sucesso some em 6 segundos.
- Um projeto Neon por projeto; nunca banco de um dentro do outro.
