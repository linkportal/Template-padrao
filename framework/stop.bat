@echo off
rem Para somente este app.
cd /d %~dp0..
where pm2 >nul 2>nul
if %errorlevel%==0 ( pm2 stop template-padrao ) else ( schtasks /end /tn "TemplatePadrao" )
pause
