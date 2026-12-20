@echo off
rem Mostra a saude do app local agora.
set PORTA=%PORT%
if "%PORTA%"=="" set PORTA=3400
powershell -NoProfile -Command "try { (Invoke-RestMethod http://localhost:%PORTA%/api/health -TimeoutSec 5) | ConvertTo-Json } catch { 'Sem resposta na porta %PORTA%' }"
pause
