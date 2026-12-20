@echo off
rem Executado pela tarefa agendada: PM2 se existir, senao loop npm.
cd /d %~dp0..
where pm2 >nul 2>nul
if %errorlevel%==0 (
  pm2 startOrRestart pm2-template\ecosystem.config.js --update-env
  exit /b 0
)
:loop
call npm run preview
timeout /t 5 /nobreak >nul
goto loop
