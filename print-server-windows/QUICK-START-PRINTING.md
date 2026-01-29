# Quick Start: Silent Printing for Windows POS

## Step 1: Check Your Printer

First, verify your thermal printer is detected:

```cmd
node check-printer.js
```

This will show if your printer is properly connected. If not detected:
- Check power and USB connection
- Install printer drivers
- Try a different USB port

## Step 2: Start Print Server

**Option A: Manual Start (for testing)**

Double-click `start-print-server.bat` and keep the window open.

**Option B: Auto-Start Service (recommended for production)**

1. Right-click `install-windows-service.bat`
2. Select "Run as Administrator"
3. Follow the prompts

The print server will now start automatically when Windows boots!

## Step 3: Test It

1. Open your POS system in the browser
2. Make a test sale
3. Receipt should print directly to thermal printer - **NO DIALOG!**

## Checking Status

If you installed as a service:

```cmd
pm2 status
pm2 logs pos-print-server
```

## Troubleshooting

**Print dialog still appears?**
- Check if print server is running (you should see the command window or check `pm2 status`)
- Visit http://localhost:9100/status in a browser - should show "online"
- Check browser console (F12) for connection errors

**Printer not detected?**
- Run `node check-printer.js` to diagnose
- Install printer manufacturer's Windows drivers
- Reconnect printer USB cable

**Need to restart the print server?**
```cmd
pm2 restart pos-print-server
```

## Each POS Station

Remember: Install and run the print server on **each** POS computer that has a receipt printer.

## Full Documentation

See `PRINTING-SETUP.md` for advanced configuration and troubleshooting.
