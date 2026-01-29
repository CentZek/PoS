# Complete Setup Guide: Venex Thermal Printer (Windows)

This guide will help you set up automatic receipt printing without any popup dialogs on your Windows POS computer.

## How It Works

```
┌─────────────────────────────────────────────────────┐
│  Cloud/Remote Server                                │
│  └─ Your POS Web Application                        │
└─────────────────────────────────────────────────────┘
                    ↓ (accessed via browser)
┌─────────────────────────────────────────────────────┐
│  Windows POS Computer                               │
│  ├─ Chrome/Edge Browser → Opens web app             │
│  ├─ Local Print Server (localhost:9100)             │
│  └─ Venex Thermal Printer (USB connected)           │
└─────────────────────────────────────────────────────┘
```

When you click print in the web app, the browser sends the receipt to your local print server (localhost:9100), which then prints directly to your Venex printer - **no popup dialog!**

---

## Prerequisites

✅ **What You Need:**
- Windows PC (your POS station)
- Venex thermal printer
- USB cable (connected between PC and printer)
- Node.js installed on Windows
- This project folder downloaded on your POS computer (contains the print server files)
- Internet connection to access your web app

---

## Step 1: Install Venex Printer Driver

1. **Download the Venex driver** from the manufacturer or installation CD
2. **Install the driver** following the on-screen instructions
3. **Connect your Venex printer** via USB
4. **Power on the printer**
5. **Test print** from Windows:
   - Go to `Settings` → `Devices` → `Printers & Scanners`
   - Find your Venex printer
   - Click `Manage` → `Print a test page`
   - ✅ If it prints, your driver is working!

---

## Step 2: Install Print Server Dependencies

Open Command Prompt (cmd) in your project folder and run:

```cmd
npm install --no-save express cors escpos escpos-usb
```

This installs the required packages for direct USB printing.

---

## Step 3: Verify Printer Detection

Check if your Venex printer is detected:

```cmd
node check-printer.js
```

**Expected Output:**
```
✅ Found 1 thermal printer(s):

Printer 1:
  Vendor ID:  XXXX
  Product ID: XXXX
  Brand: Unknown (or Venex)

✅ Your printer is ready to use!
```

**If you see "No USB printers detected":**
- Unplug and replug the USB cable
- Try a different USB port
- Reinstall the Venex driver
- Restart your computer
- Check if printer shows up in Device Manager (Windows key + X → Device Manager → USB Controllers)

---

## Step 4: Start the Print Server (Test Mode)

For testing, start the print server manually:

```cmd
start-print-server.bat
```

A command window will open showing:
```
=================================================================
  POS Print Server Started
=================================================================
  Server running on: http://localhost:9100
  Status endpoint: http://localhost:9100/status
=================================================================

Waiting for print jobs...
```

**Keep this window open** - closing it stops the print server.

---

## Step 5: Test Receipt Printing

1. Open your POS web app URL in Chrome or Edge browser
   - Example: `https://yourapp.com` or whatever URL your app is hosted at
2. Make a test sale
3. Click the print button

**What Should Happen:**
- ✅ Receipt prints directly to Venex printer
- ✅ NO popup dialog appears
- ✅ Print server window shows "Successfully sent to printer"

**If you still see a print dialog:**
- Make sure the print server window is still open
- Open a new browser tab to http://localhost:9100/status (should show "online")
- Press F12 in your POS app and check Console tab for errors
- The browser connects to both: your remote web app AND local print server (localhost:9100)

---

## Step 6: Install as Windows Service (Auto-Start)

Once testing works, install the print server to start automatically:

1. **Right-click** on `install-windows-service.bat`
2. Select **"Run as Administrator"**
3. Follow the prompts

The service will now:
- ✅ Start automatically when Windows boots
- ✅ Run in background (no visible window)
- ✅ Restart automatically if it crashes

**To check service status:**
```cmd
pm2 status
```

**To view logs:**
```cmd
pm2 logs pos-print-server
```

**To restart service:**
```cmd
pm2 restart pos-print-server
```

**To stop service:**
```cmd
pm2 stop pos-print-server
```

**To uninstall service:**
```cmd
pm2 delete pos-print-server
pm2 save
```

---

## Step 7: How Browser Connects to Print Server

Your browser connects to TWO places:
1. **Remote web app** - wherever your POS app is hosted (cloud/server)
2. **Local print server** - localhost:9100 on your Windows PC

When you click print:
- Web app (running remotely) sends print command to browser
- Browser sends receipt data to localhost:9100
- Print server sends to Venex printer via USB

**To verify everything is working:**

1. **Print server is running:**
   - Open new tab: http://localhost:9100/status
   - Should show: `{"status":"online",...}`

2. **Browser can reach both endpoints:**
   - Your web app URL loads (remote connection ✅)
   - localhost:9100/status works (local connection ✅)

3. **Check for errors:**
   - Press F12 in your POS app
   - Go to Console tab
   - Look for connection errors or CORS issues

**Important:** The print server MUST run on the same Windows PC where you're using the browser. You cannot print to another computer's printer.

---

## Step 8: Configure Venex Printer Settings (Optional)

For best results, configure your Venex printer:

### Print Density
If receipts are too light or too dark:
1. Press and hold the FEED button while turning on printer
2. Release when it starts printing
3. Adjust density setting in the printed menu
4. Print a test receipt

### Paper Size
Most Venex thermal printers use 80mm (3 inch) paper. The print server is configured for this width.

### Auto-Cut
If your Venex has auto-cut feature:
- Enable it in the printer's DIP switches or software settings
- The print server sends a cut command after each receipt

---

## Multiple POS Stations

If you have multiple checkout stations:

**Setup for each station:**
1. Download this project folder to each Windows PC
2. Install and run print server (`install-windows-service.bat` as admin)
3. Connect Venex printer via USB to that specific PC
4. Open your web app in browser on that PC

**Each station:**
- Accesses the SAME remote web app URL
- Runs its OWN local print server (localhost:9100)
- Prints to its OWN connected Venex printer

**Example with 3 stations:**
```
Station 1 PC: Browser → yourapp.com + localhost:9100 → Venex Printer 1
Station 2 PC: Browser → yourapp.com + localhost:9100 → Venex Printer 2
Station 3 PC: Browser → yourapp.com + localhost:9100 → Venex Printer 3
```

**Do NOT:**
- Try to print to another computer's printer over the network
- Share one print server for multiple printers
- Install the web app locally (it's already hosted remotely)

---

## Troubleshooting

### Problem: "No USB printers detected"

**Solutions:**
1. Check USB connection and power
2. Install/reinstall Venex driver
3. Try different USB port
4. Check Device Manager for USB issues
5. Restart computer

### Problem: Print dialog still appears

**Solutions:**
1. Verify print server is running: `pm2 status` or check if `start-print-server.bat` window is open
2. Test status endpoint in browser: http://localhost:9100/status (should show "online")
3. Check browser console (F12) for JavaScript errors or connection failures
4. The web app might be trying to use regular browser print instead of localhost:9100
5. Check for CORS errors in browser console - the print server allows all origins by default
6. Clear browser cache and hard reload (Ctrl+Shift+R)
7. Try a different browser (Chrome or Edge recommended)

### Problem: Prints to wrong printer

**Solutions:**
1. The print server uses the first detected USB thermal printer
2. Disconnect other thermal printers
3. Make sure only Venex is connected

### Problem: Garbled text or strange characters

**Solutions:**
1. Check printer encoding settings
2. Venex printers typically use Code Page 437 or 850
3. Update print server to specify correct encoding if needed
4. Test with English-only text first

### Problem: Print server crashes or stops

**Solutions:**
1. Check logs: `pm2 logs pos-print-server`
2. Restart: `pm2 restart pos-print-server`
3. Check for USB power issues
4. Update Node.js to latest LTS version
5. Reinstall dependencies: `npm install --no-save express cors escpos escpos-usb`

### Problem: Printer cuts but doesn't print

**Solutions:**
1. Check paper is loaded correctly
2. Remove paper, check for jams
3. Clean print head with isopropyl alcohol
4. Check print density setting (might be too light)

---

## Daily Operations

### Starting Your Day
1. **Turn on Windows PC and Venex printer**
2. **Print server:**
   - If installed as service: Starts automatically (nothing to do!)
   - If manual mode: Double-click `start-print-server.bat`
3. **Open your web app in browser** (Chrome or Edge)
   - Example: https://yourapp.com
4. **Ready to take orders and print receipts!**

### Ending Your Day
1. Close browser when done
2. **Print server:**
   - If installed as service: Leave it running (automatic)
   - If manual mode: Close the print server window
3. You can leave the PC on or shut it down

### Printer Maintenance
- Clean print head weekly (isopropyl alcohol on cotton swab)
- Replace paper roll when low
- Keep spare paper rolls and printer cleaning supplies

---

## Technical Details

**Port:** 9100
**Protocol:** HTTP POST with JSON payload
**Endpoint:** http://localhost:9100
**Status Check:** http://localhost:9100/status

The print server receives receipt data from the web app and sends it directly to the Venex printer using ESC/POS commands over USB.

**Security Note:** The print server only accepts connections from localhost (your own computer) for security.

---

## Need Help?

If you're still having issues after following this guide:

1. Run diagnostics: `node check-printer.js`
2. Check logs: `pm2 logs pos-print-server`
3. Test status: http://localhost:9100/status
4. Check browser console (F12) for errors
5. Verify Windows firewall isn't blocking localhost connections
6. Try restarting the print server and browser

---

## Summary Checklist

- [ ] Node.js installed on Windows PC
- [ ] Project folder downloaded to Windows PC
- [ ] Venex driver installed
- [ ] Printer connected via USB and powered on
- [ ] Dependencies installed (`npm install --no-save express cors escpos escpos-usb`)
- [ ] Printer detected (`node check-printer.js` shows "Found 1 thermal printer")
- [ ] Print server installed as service (`install-windows-service.bat` run as admin)
- [ ] Service running (`pm2 status` shows "online")
- [ ] Web app opens in browser (from remote URL)
- [ ] localhost:9100/status shows "online" in browser
- [ ] Test receipt printed successfully
- [ ] No print dialog appears

**You're all set! Your Venex printer will now print receipts automatically without any popups when you use the web app in your browser.**
