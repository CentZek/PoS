@echo off
echo ========================================
echo  POS Print Server - Windows Service Setup
echo ========================================
echo.
echo This will install the print server to run automatically on startup.
echo.
echo Prerequisites:
echo   - Node.js must be installed
echo   - Run this as Administrator
echo.
pause

echo Installing dependencies...
call npm install --no-save express cors escpos escpos-usb

echo.
echo Installing PM2 (process manager)...
call npm install -g pm2
call npm install -g pm2-windows-startup

echo.
echo Setting up PM2 to start on boot...
call pm2-startup install

echo.
echo Starting print server...
call pm2 start print-server.js --name "pos-print-server"

echo.
echo Saving PM2 configuration...
call pm2 save

echo.
echo ========================================
echo  Installation Complete!
echo ========================================
echo.
echo The print server will now start automatically when Windows boots.
echo.
echo Useful commands:
echo   pm2 status              - Check if server is running
echo   pm2 logs                - View server logs
echo   pm2 restart pos-print-server - Restart the server
echo   pm2 stop pos-print-server    - Stop the server
echo.
pause
