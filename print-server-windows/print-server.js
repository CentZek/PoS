#!/usr/bin/env node

/**
 * Local Print Server for POS Receipt Printing (Windows)
 *
 * This server receives print jobs from the web app and sends them directly
 * to thermal receipt printers using Windows printing APIs (no native compilation required).
 *
 * Installation:
 *   npm install
 *
 * Usage:
 *   node print-server.js
 *
 * The server will run on http://localhost:9100
 */

const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = 9100;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

function getPrinters() {
  return new Promise((resolve, reject) => {
    const psCommand = 'Get-Printer | Select-Object -ExpandProperty Name';
    const command = `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psCommand}"`;

    exec(command, (error, stdout, stderr) => {
      if (error) {
        reject(error);
        return;
      }
      const printers = stdout
        .split('\n')
        .map(line => line.trim())
        .filter(line => line);
      resolve(printers);
    });
  });
}

function printText(printerName, text) {
  return new Promise((resolve, reject) => {
    const tempFile = path.join(os.tmpdir(), `receipt-${Date.now()}.prn`);

    try {
      const buffer = Buffer.from(text, 'binary');
      fs.writeFileSync(tempFile, buffer);
      console.log(`Created RAW temp file: ${tempFile}`);
      console.log(`Buffer size: ${buffer.length} bytes`);
    } catch (err) {
      reject(new Error(`Failed to create temp file: ${err.message}`));
      return;
    }

    console.log(`\nAttempting RAW print to: ${printerName}`);
    console.log(`Data size: ${text.length} bytes`);

    const command = `cmd /c copy /b "${tempFile}" "\\\\%COMPUTERNAME%\\${printerName}"`;

    console.log(`Executing command: ${command}`);

    exec(command, { timeout: 15000 }, (error, stdout, stderr) => {
      console.log('\n--- Print Command Result ---');
      if (stdout) console.log('Output:', stdout.trim());
      if (stderr) console.log('Stderr:', stderr.trim());

      setTimeout(() => {
        try {
          if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
        } catch (e) {
          console.warn('Could not clean up temp file:', e.message);
        }

        if (error) {
          console.error('❌ Print command failed:', error.message);
          reject(new Error(`Print failed: ${stderr || error.message}`));
          return;
        }

        console.log('✅ RAW data sent to printer via copy command!');
        resolve();
      }, 1000);
    });
  });
}

app.get('/printers', async (req, res) => {
  try {
    const printers = await getPrinters();
    res.json({
      success: true,
      printers: printers
    });
  } catch (error) {
    console.error('Error getting printers:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.post('/', async (req, res) => {
  try {
    const { printer, data } = req.body;

    console.log(`\n${'='.repeat(50)}`);
    console.log('Received print job:');
    console.log(`Printer: ${printer || 'default'}`);
    console.log(`Data length: ${data?.length || 0} bytes`);
    console.log(`${'='.repeat(50)}`);

    if (!data) {
      res.status(400).json({
        success: false,
        error: 'No data provided'
      });
      return;
    }

    const printers = await getPrinters();
    let targetPrinter = printer;

    if (!targetPrinter || targetPrinter.trim() === '') {
      console.log('🔍 No printer specified, auto-detecting...');
      console.log('Available printers:', printers);
      const venexPrinter = printers.find(p =>
        p.toLowerCase().includes('pos') ||
        p.toLowerCase().includes('203dpi') ||
        p.toLowerCase().includes('venex')
      );
      targetPrinter = venexPrinter || printers[0];
      console.log('✓ Auto-detected printer:', targetPrinter);
    }

    if (!targetPrinter) {
      console.error('❌ No printers found');
      res.status(500).json({
        success: false,
        error: 'No printers available'
      });
      return;
    }

    console.log(`📄 Sending to printer: ${targetPrinter}`);

    await printText(targetPrinter, data);

    console.log('✅ Print job completed successfully');

    res.status(200).json({
      success: true,
      message: 'Print job sent to printer',
      printer: targetPrinter
    });

  } catch (error) {
    console.error('❌ Error processing print job:', error);
    console.log('\nPrint content (console output for debugging):\n');
    console.log(req.body.data);
    console.log('\n' + '='.repeat(50) + '\n');

    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

app.get('/status', (req, res) => {
  res.json({
    status: 'online',
    server: 'POS Print Server',
    version: '5.0.0',
    platform: 'Windows (RAW Binary w/ ASCII Encoding)'
  });
});

app.listen(PORT, () => {
  console.log(`\n${'='.repeat(60)}`);
  console.log('  POS Print Server v5.0 - RAW Binary w/ ASCII Encoding');
  console.log(`${'='.repeat(60)}`);
  console.log(`  Server running on: http://localhost:${PORT}`);
  console.log(`  Status endpoint: http://localhost:${PORT}/status`);
  console.log(`  Printers endpoint: http://localhost:${PORT}/printers`);
  console.log(`${'='.repeat(60)}\n`);
  console.log('Ready to print receipts in English (ASCII encoding)...\n');
});
