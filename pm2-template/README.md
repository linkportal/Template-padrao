# pm2-template/ — PM2

Mesma estrutura da pasta `_Template-padrão` do Renato (setup, start,
install-service, uninstall-service, quick-start, logs): reaproveitar
os scripts de lá e atualizar a partir daqui, sem substituir sem comparar.

- `ecosystem.config.js` — app, autorestart, watch desligado,
  `max_memory_restart` 512M, logs em `logs/`, porta via `PORT` (3400).
- `setup.bat` — instala o PM2 global e sobe o app.
- `start.bat` — sobe/reinicia só este app.
- `install-service.bat` / `uninstall-service.bat` — PM2 como serviço
  do Windows (pm2-windows-service) para subir sem logon.
- `quick-start.bat` — setup + start em um clique.
