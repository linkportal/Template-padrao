@echo off
rem Instala o watchdog como tarefa agendada no logon.
net session >nul 2>nul || (echo Execute como administrador. & pause & exit /b 1)
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$acao = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('\"' + '%~dp0watchdog-hidden.vbs' + '\"'); ^
   $gatilho = New-ScheduledTaskTrigger -AtLogOn -Delay (New-TimeSpan -Seconds 45); ^
   $conf = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Seconds 0); ^
   Register-ScheduledTask -TaskName 'TemplatePadraoWatchdog' -Action $acao -Trigger $gatilho -Settings $conf -Force | Out-Null; ^
   Start-ScheduledTask -TaskName 'TemplatePadraoWatchdog'"
echo Watchdog instalado e iniciado.
pause
