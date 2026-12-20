@echo off
cd /d %~dp0..
pm2 startOrRestart pm2-template\ecosystem.config.js --update-env
pause
