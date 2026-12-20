@echo off
set PORTA=%PORT%
if "%PORTA%"=="" set PORTA=3400
where pm2 >nul 2>nul
if %errorlevel%==0 pm2 status
powershell -NoProfile -Command "try { (Invoke-RestMethod http://localhost:%PORTA%/api/health -TimeoutSec 5) | ConvertTo-Json -Compress } catch { 'Sem resposta na porta %PORTA%' }"
pause
