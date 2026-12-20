@echo off
net session >nul 2>nul || (echo Execute como administrador. & pause & exit /b 1)
schtasks /end /tn "TemplatePadraoWatchdog" 2>nul
schtasks /delete /tn "TemplatePadraoWatchdog" /f
pause
