@echo off
setlocal
title kiridashi
set "PATH=%~dp0bin;%PATH%"
"%~dp0node.exe" "%~dp0app\launch.mjs" %*
if errorlevel 1 pause
