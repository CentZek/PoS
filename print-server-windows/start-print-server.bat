@echo off
echo ========================================
echo  POS Print Server Startup
echo ========================================
echo.
echo Installing dependencies...
call npm install --no-save express cors escpos escpos-usb
echo.
echo Starting print server...
echo.
node print-server.js
pause
