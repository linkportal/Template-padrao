@echo off
rem Cria tarefa agendada no logon + regra de firewall da porta (3400).
net session >nul 2>nul || (echo Execute como administrador. & pause & exit /b 1)
set PORTA=%PORT%
if "%PORTA%"=="" set PORTA=3400
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "if (-not (Get-NetFirewallRule -DisplayName 'TemplatePadrao (porta %PORTA%)' -ErrorAction SilentlyContinue)) { New-NetFirewallRule -DisplayName 'TemplatePadrao (porta %PORTA%)' -Direction Inbound -Protocol TCP -LocalPort %PORTA% -Profile Private -Action Allow | Out-Null }; ^
   $acao = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('\"' + '%~dp0start-server.vbs' + '\"'); ^
   $gatilho = New-ScheduledTaskTrigger -AtLogOn -Delay (New-TimeSpan -Seconds 30); ^
   $conf = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Seconds 0); ^
   Register-ScheduledTask -TaskName 'TemplatePadrao' -Action $acao -Trigger $gatilho -Settings $conf -Force | Out-Null; ^
   Start-ScheduledTask -TaskName 'TemplatePadrao'"
echo Tarefa TemplatePadrao criada e iniciada (porta %PORTA%).
pause
