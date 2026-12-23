@echo off
rem Lockd - pemulihan sistem. Hanya mengembalikan pengaturan sistem dari snapshot.
rem Bila dijalankan saat sesi aktif, tetap memulihkan tetapi dicatat sebagai pelanggaran.
title Lockd - Pemulihan Sistem
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\pemulihan_sistem.ps1"
echo.
pause
