@echo off
rem Mobile app ke screenshots, documentation ke liye.
rem Pehle START-BeakerBreakers.bat chalayein, phir yeh file.
title Beaker Breakers - Mobile screenshots
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 set "PATH=C:\Program Files\nodejs;%PATH%"
node "%~dp0tools\mobile-screens.mjs"
echo.
echo  Screenshots: Documentation\Mobile Screenshots
pause
