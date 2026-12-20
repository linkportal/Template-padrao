# framework/ — ligar, desligar e ver o app local

Mesma estrutura da pasta `_Template-padrão` do Renato; reaproveitar os
scripts de lá e atualizar a partir daqui, sem substituir sem comparar.
O código dos objetos (Projeto, Tabela, Grid...) fica em `src/framework/`.

- `start.bat` — sobe o app (PM2 se existir, senão a tarefa agendada)
- `start.vbs` — o mesmo, sem janela
- `stop.bat` — para o app
- `status.bat` — mostra PM2 e testa `/api/health`
