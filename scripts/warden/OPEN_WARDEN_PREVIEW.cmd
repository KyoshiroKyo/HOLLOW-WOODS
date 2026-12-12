@echo off
title HOLLOW WOODS - HEADLESS WARDEN DEVELOPER PREVIEW
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0developer\serve-preview.ps1"
if errorlevel 1 pause
