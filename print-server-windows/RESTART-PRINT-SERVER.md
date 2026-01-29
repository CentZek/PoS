# Restart Print Server - IMPORTANT

The print server has been updated to fix the Chinese character encoding issue.

## Quick Steps to Restart:

1. **Stop the current print server** (if running):
   - Find the Command Prompt window running the print server
   - Press `Ctrl + C` to stop it

2. **Start the updated print server**:
   - Double-click `start-print-server.bat`
   - OR open Command Prompt in this folder and run:
     ```
     node print-server.js
     ```

3. **Test a print** from the web app

## What Was Fixed:

1. **Added ESC/POS initialization commands** to force ASCII character set:
   - `ESC @` - Initializes the printer
   - `ESC t 0` - Sets character code table to USA/PC437 (English)

2. **Changed Windows print method** to use RAW binary copy:
   - Now using `copy /b` command to send RAW data directly to printer
   - This bypasses Windows text rendering that was converting to Chinese

3. **Simplified receipt format**:
   - Clean, readable text-only format
   - No images or ASCII art that could cause encoding issues

## The receipt should now print in clean English with no Chinese characters!
