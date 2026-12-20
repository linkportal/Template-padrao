@echo off
cd /d %~dp0..
call npm install
call npm run build
where pm2 >nul 2>nul || call npm install -g pm2
pm2 startOrRestart pm2-template\ecosystem.config.js --update-env
pm2 save
pause
