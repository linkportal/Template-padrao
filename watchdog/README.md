# watchdog/ — vigia do app

Mesma estrutura da pasta `_Template-padrão` do Renato (watchdog.js,
monitor-sites.bat, install/uninstall/start-watchdog.bat,
watchdog-hidden.vbs): reaproveitar e atualizar, sem substituir sem
comparar.

O watchdog testa `http://localhost:PORTA/api/health` a cada minuto
(porta via `PORT`, padrão 3400). Se não responder, reinicia o app
(PM2, ou a tarefa agendada) e registra em `watchdog.log`.
