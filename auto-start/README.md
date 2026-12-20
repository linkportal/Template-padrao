# auto-start/ — subir no logon

Mesma estrutura da pasta `_Template-padrão` do Renato (setup.bat,
start-server.bat/.vbs): reaproveitar e atualizar, sem substituir sem
comparar. É o mesmo desenho do Kaiross01 (tarefa agendada + firewall).

- `setup.bat` — cria a tarefa agendada "TemplatePadrao" no logon
  (30s de atraso, reinicia se cair) e libera a porta no Firewall
  (rede privada). Pede administrador.
- `start-server.bat` / `start-server.vbs` — o que a tarefa executa:
  PM2 se existir; senão `npm run preview` em loop de restart.
