@echo off
rem PM2 como servico do Windows: sobe no boot, antes do logon.
rem Requer administrador. Alternativa sem servico: pasta auto-start/.
net session >nul 2>nul || (echo Execute como administrador. & pause & exit /b 1)
call npm install -g pm2 pm2-windows-service
pm2-service-install -n TemplatePadraoPM2
pause
