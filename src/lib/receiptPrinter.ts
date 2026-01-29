import { CartItem } from '../types';

export interface ReceiptData {
  receiptNumber: string;
  cashierUsername: string;
  location: string;
  shift: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  subtotal: number;
  total: number;
  paymentMethod: string;
  priceTier?: number;
  amountPaid?: number;
  change?: number;
  currency?: string;
  date: Date;
}

export class ReceiptPrinter {
  private static ESC = '\x1B';
  private static GS = '\x1D';
  private static PRINT_SERVER_URL = 'http://localhost:9100';
  private static USE_DIRECT_PRINT = true;
  private static PRINTER_NAME = '';

  static openCashDrawer(): string {
    return `${this.ESC}p\x00\x19\xFA`;
  }

  private static async sendToThermalPrinter(data: ReceiptData, openDrawer: boolean): Promise<boolean> {
    try {
      console.log('🖨️ Sending to thermal printer at:', this.PRINT_SERVER_URL);
      const escposCommands = this.generateESCPOSCommands(data, openDrawer);

      const response = await fetch(this.PRINT_SERVER_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          printer: this.PRINTER_NAME,
          data: escposCommands,
        }),
        signal: AbortSignal.timeout(10000),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        console.error('❌ Printer error:', result.error || 'Unknown error');
        if (result.details) console.error('Details:', result.details);
        if (result.solution) console.warn('💡 Solution:', result.solution);
        throw new Error(result.error || 'Printer error - check print server logs');
      }

      console.log('✅ Thermal printer success:', result.message);
      return true;
    } catch (error) {
      if (error instanceof Error && error.message.includes('Printer error')) {
        throw error;
      }
      console.error('⚠️ Print server connection failed:', error);
      throw new Error(`Print server unreachable at ${this.PRINT_SERVER_URL}. Is the print server running?`);
    }
  }

  private static generateESCPOSCommands(data: ReceiptData, openDrawer: boolean): string {
    let receipt = '';

    receipt += this.ESC + '@';
    receipt += this.ESC + 't' + String.fromCharCode(0);
    receipt += this.ESC + '!' + String.fromCharCode(0);

    receipt += '\n       POINT OF SALE\n\n';
    receipt += 'Receipt: ' + data.receiptNumber + '\n';
    receipt += 'Cashier: ' + data.cashierUsername + '\n';
    receipt += 'Location: ' + data.location + '  Shift: A\n';
    receipt += data.date.toLocaleDateString() + ' ' + data.date.toLocaleTimeString() + '\n';
    receipt += '\n';

    data.items.forEach(item => {
      const itemName = item.name.length > 24 ? item.name.substring(0, 24) : item.name;
      const tierLabel = data.priceTier && data.priceTier !== 1 ? (' (' + (data.priceTier === 3 ? 'Staff' : 'T' + data.priceTier) + ')') : '';
      receipt += itemName + tierLabel + '\n';
      receipt += item.quantity + ' x ' + item.price.toLocaleString() + ' ' + (data.currency || 'IQD') + ' = ' + item.total.toLocaleString() + '\n';
    });

    receipt += '\n';
    receipt += 'SUBTOTAL: ' + data.subtotal.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
    receipt += 'TOTAL: ' + data.total.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
    receipt += '\nPayment: ' + data.paymentMethod + '\n';

    if (data.amountPaid && data.change !== undefined) {
      receipt += 'Paid: ' + data.amountPaid.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
      receipt += 'Change: ' + data.change.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
    }

    receipt += '\n    Thank you!\n';
    receipt += '\n\n';

    if (openDrawer) {
      receipt += this.openCashDrawer();
    }

    receipt += this.ESC + 'd' + String.fromCharCode(3);

    return receipt;
  }

  static formatReceipt(data: ReceiptData): string {
    let receipt = '';

    receipt += '------------------------------\n';
    receipt += 'POINT OF SALE\n';
    receipt += '------------------------------\n';
    receipt += '\n';
    receipt += 'Receipt: ' + data.receiptNumber + '\n';
    receipt += 'Cashier: ' + data.cashierUsername + '\n';
    receipt += 'Location: ' + data.location + '  Shift: A\n';
    receipt += 'Date: ' + data.date.toLocaleDateString() + ', ' + data.date.toLocaleTimeString() + '\n';
    receipt += '------------------------------\n';
    receipt += '\n';
    receipt += 'ITEMS:\n';
    receipt += '------------------------------\n';
    receipt += '\n';

    data.items.forEach(item => {
      const itemName = item.name.length > 20 ? item.name.substring(0, 20) : item.name;
      const tierLabel = data.priceTier && data.priceTier !== 1 ? (data.priceTier === 3 ? 'Staff' : 'Tier ' + data.priceTier) : 'Regular';
      receipt += itemName + ' (' + tierLabel + ')\n';
      receipt += '  ' + item.quantity + ' x ' + item.price.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
      receipt += '  ' + item.total.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
      receipt += '------------------------------\n';
    });

    receipt += '\n';
    receipt += 'SUBTOTAL:  ' + data.subtotal.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
    receipt += 'TOTAL:     ' + data.total.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
    receipt += '\n';
    receipt += 'Payment Method: ' + data.paymentMethod + '\n';

    if (data.amountPaid && data.change !== undefined) {
      receipt += 'Paid: ' + data.amountPaid.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
      receipt += 'Change: ' + data.change.toLocaleString() + ' ' + (data.currency || 'IQD') + '\n';
    }

    receipt += '\n';
    receipt += '==============================\n';
    receipt += 'Thank you for your\n';
    receipt += 'purchase!\n';
    receipt += '==============================\n';
    receipt += '\n';
    receipt += '\n';

    return receipt;
  }

  private static printWithBrowser(data: ReceiptData, openDrawer: boolean): void {
    const receiptContent = this.formatReceipt(data);

    const printWindow = window.open('', '_blank', 'width=300,height=600');
    if (!printWindow) {
      console.error('Popup blocked - please allow popups for printing');
      alert('⚠️ Popup Blocked!\n\nPlease allow popups for this site to print receipts.\n\nReceipt #' + data.receiptNumber);
      return;
    }

    console.log('Writing content to print window...');
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt ${data.receiptNumber}</title>
          <style>
            @media print {
              @page {
                size: 80mm auto;
                margin: 0;
              }
              body {
                margin: 0;
                padding: 5mm;
              }
            }
            body {
              font-family: 'Courier New', monospace;
              font-size: 12px;
              line-height: 1.4;
              white-space: pre-wrap;
              width: 80mm;
              margin: 0 auto;
            }
          </style>
          <script>
            console.log('Receipt print window opened');
            window.onload = function() {
              console.log('Receipt window loaded, opening print dialog...');
              setTimeout(function() {
                window.print();
              }, 100);
            };
            window.onafterprint = function() {
              console.log('Print dialog closed');
              setTimeout(function() {
                window.close();
              }, 100);
            };
            // Fallback in case onload doesn't fire
            setTimeout(function() {
              if (!window.printCalled) {
                console.log('Fallback: Opening print dialog');
                window.print();
              }
            }, 500);
          </script>
        </head>
        <body>
          ${receiptContent.replace(/\n/g, '<br>')}
        </body>
      </html>
    `);

    printWindow.document.close();
    console.log('Print window content written and document closed');
  }

  static async printReceipt(data: ReceiptData, openDrawer: boolean = false): Promise<void> {
    console.log('printReceipt called - USE_DIRECT_PRINT:', this.USE_DIRECT_PRINT);

    if (this.USE_DIRECT_PRINT) {
      console.log('Attempting to send to thermal printer...');
      await this.sendToThermalPrinter(data, openDrawer);
      console.log('✅ Receipt sent to thermal printer successfully');
      return;
    }

    console.log('Direct print disabled, using browser print dialog...');
    this.printWithBrowser(data, openDrawer);
  }

  static async autoPrintReceipt(data: ReceiptData, openDrawer: boolean = false): Promise<void> {
    console.log('autoPrintReceipt called with data:', data);
    try {
      await this.printReceipt(data, openDrawer);
    } catch (error) {
      console.error('❌ Print Error:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      alert(`⚠️ Print Failed\n\n${errorMessage}\n\nReceipt #${data.receiptNumber}\n\nPlease:\n1. Check if print server is running\n2. Verify printer name matches\n3. Check console for details`);
    }
  }

  static printDailyReport(): void {
    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (!printWindow) {
      console.error('Popup blocked - please allow popups for printing');
      return;
    }

    const reportContent = document.querySelector('#daily-report-content');
    if (!reportContent) {
      console.error('Report content not found');
      printWindow.close();
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Daily Sales Report</title>
          <style>
            @media print {
              @page {
                size: A4 portrait;
                margin: 15mm;
              }
              body {
                margin: 0;
                padding: 0;
              }
              .no-print {
                display: none !important;
              }
              .print-only {
                display: block !important;
              }
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              font-size: 12px;
              line-height: 1.4;
              color: #000;
            }
            .print-only {
              display: none;
            }
            * {
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
          </style>
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.print();
              }, 250);
            };
            window.onafterprint = function() {
              setTimeout(function() {
                window.close();
              }, 100);
            };
          </script>
        </head>
        <body>
          ${reportContent.innerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
  }
}
