@echo off
net session >nul 2>nul || (echo Execute como administrador. & pause & exit /b 1)
pm2-service-uninstall -n TemplatePadraoPM2
pause
