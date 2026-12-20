@echo off
rem Sobe somente este app (porta padrao 3400). Nao reinicia o PC.
set PORTA=%PORT%
if "%PORTA%"=="" set PORTA=3400
cd /d %~dp0..
where pm2 >nul 2>nul
if %errorlevel%==0 (
  pm2 startOrRestart pm2-template\ecosystem.config.js --update-env
) else (
  schtasks /run /tn "TemplatePadrao"
)
timeout /t 4 /nobreak >nul
powershell -NoProfile -Command "try { (Invoke-RestMethod http://localhost:%PORTA%/api/health -TimeoutSec 5) | ConvertTo-Json -Compress } catch { 'App ainda nao respondeu na porta %PORTA%' }"
pause
