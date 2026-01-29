# Troubleshooting Print Issues

## The Problem

Your screenshots show:
- POS app says "Receipt sent successfully"
- Print server says "Print job completed successfully"
- **BUT nothing physically prints**

This means Windows is silently failing to send the job to the actual printer.

## Run These Diagnostic Steps

### Step 1: Check Printer Health

Run this command:
```cmd
node diagnose-printer.js
```

This will show you:
- If Windows can see your printer
- The printer's current status
- Driver information
- Port configuration
- Any jobs stuck in queue

**Look for:** Printer status should be "Normal" or "Idle"

### Step 2: Test Different Print Methods

Run this command:
```cmd
node test-direct-print.js
```

This will try 4 different ways to print:
1. Using notepad.exe print command
2. Using Windows `print` command
3. Using PowerShell Out-Printer
4. Checking if jobs appear in queue

**What to watch for:** Did ANY of these methods produce a physical print?

### Step 3: Manual Windows Test Page

1. Open Windows Settings
2. Go to: Devices > Printers & Scanners
3. Click on "POS PRINTER 203DPI series"
4. Click "Manage"
5. Click "Print a test page"

**Critical question:** Did the Windows test page print?

## Interpreting Results

### If Windows Test Page Prints

The printer itself works fine. The issue is with how we're sending data. This likely means:
- The printer doesn't accept plain text via the print spooler
- The printer needs RAW data sent directly to USB port
- The printer driver has special requirements

**Solution:** We need to send RAW data directly to the USB port, bypassing Windows print spooler.

### If Windows Test Page Does NOT Print

The printer has a hardware or driver issue:

**Check these:**
1. Printer powered on?
2. USB cable firmly connected?
3. Paper loaded correctly?
4. Printer showing any error lights?
5. Try unplugging USB, wait 10 seconds, plug back in
6. Right-click printer → See what's printing → Is printer paused?

### If `node diagnose-printer.js` Shows Errors

**"Cannot find printer"** - The printer name changed or printer isn't installed
- Run: `node list-all-printers.js`
- Find the exact printer name
- Make sure POS app uses that exact name

**"Printer status: Error"** - Printer has an error
- Check printer display panel
- Check paper, ink, connections
- Try restarting the printer

## About rmdir Command

If `rmdir /s /q node_modules` fails, it's because:

1. You're not in the right directory
   ```cmd
   cd C:\path\to\print-server-windows
   dir
   ```
   You should see `package.json` and `print-server.js`

2. Or node_modules doesn't exist yet (that's OK)
   ```cmd
   npm install
   ```

3. Or files are locked
   ```cmd
   taskkill /f /im node.exe
   ```
   Then try again

## Next Steps Based on Results

**Post the output from:**
```cmd
node diagnose-printer.js
```

and

```cmd
node test-direct-print.js
```

This will tell us exactly what's wrong and what method we need to use.

## Common Fixes

### Fix 1: Printer Is Offline
Right-click printer → Set as default printer → Use printer offline (uncheck)

### Fix 2: Printer Driver Is Generic
Your Venex POS printer needs its specific driver. Download from manufacturer website.

### Fix 3: USB Port Issue
Try different USB port, or unplug other USB devices.

### Fix 4: Print Spooler Crashed
```cmd
net stop spooler
net start spooler
```

### Fix 5: Printer Needs RAW Data
This printer might not accept formatted text through Windows spooler. It needs ESC/POS commands sent directly to USB. We have a solution for this, but need to confirm first.
