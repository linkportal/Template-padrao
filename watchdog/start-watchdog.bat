@echo off
cd /d %~dp0..
node watchdog\watchdog.js
pause
