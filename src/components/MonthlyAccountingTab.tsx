import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Printer, Calendar, MapPin } from 'lucide-react';

interface DailySalesData {
  date: string;
  location: string;
  location_id: string;
  cash_total: number;
  card_total: number;
  cash_count: number;
  card_count: number;
  total: number;
}

interface LocationOption {
  id: string;
  name: string;
}

export default function MonthlyAccountingTab() {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [salesData, setSalesData] = useState<DailySalesData[]>([]);
  const [loading, setLoading] = useState(false);
  const [groupBy, setGroupBy] = useState<'day' | 'location'>('day');
  const [reportType, setReportType] = useState<'summary' | 'daily'>('summary');

  useEffect(() => {
    loadLocations();
    setDefaultDates();
  }, []);

  const setDefaultDates = () => {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

    setStartDate(firstDay.toISOString().split('T')[0]);
    setEndDate(today.toISOString().split('T')[0]);
  };

  const loadLocations = async () => {
    const { data } = await supabase
      .from('locations')
      .select('id, name')
      .order('name');

    if (data) {
      setLocations(data);
    }
  };

  const loadSalesData = async () => {
    if (!startDate || !endDate) {
      alert('Please select both start and end dates');
      return;
    }

    setLoading(true);
    try {
      let query = supabase
        .from('v_daily_sales_summary')
        .select('*')
        .gte('sale_date', startDate)
        .lte('sale_date', endDate)
        .order('sale_date', { ascending: false });

      if (selectedLocations.length > 0) {
        query = query.in('location_id', selectedLocations);
      }

      const { data, error } = await query;

      if (error) throw error;

      if (data) {
        const grouped = groupSalesData(data);
        setSalesData(grouped);
      }
    } catch (error) {
      console.error('Error loading sales data:', error);
      alert('Failed to load sales data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const groupSalesData = (data: any[]): DailySalesData[] => {
    const groupedMap = new Map<string, DailySalesData>();

    data.forEach((row) => {
      const date = row.sale_date;
      const locationId = row.location_id;
      const locationName = row.location_name || 'Unknown';
      const key = `${date}-${locationId}`;

      if (!groupedMap.has(key)) {
        groupedMap.set(key, {
          date,
          location: locationName,
          location_id: locationId,
          cash_total: 0,
          card_total: 0,
          cash_count: 0,
          card_count: 0,
          total: 0,
        });
      }

      const group = groupedMap.get(key)!;
      const amount = row.total_revenue || 0;
      const count = row.transaction_count || 0;

      if (row.payment_method === 'cash') {
        group.cash_total += amount;
        group.cash_count += count;
      } else if (row.payment_method === 'card') {
        group.card_total += amount;
        group.card_count += count;
      }

      group.total += amount;
    });

    return Array.from(groupedMap.values()).sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      return a.location.localeCompare(b.location);
    });
  };

  const toggleLocation = (locationId: string) => {
    setSelectedLocations((prev) =>
      prev.includes(locationId)
        ? prev.filter((id) => id !== locationId)
        : [...prev, locationId]
    );
  };

  const selectAllLocations = () => {
    setSelectedLocations(locations.map((l) => l.id));
  };

  const clearAllLocations = () => {
    setSelectedLocations([]);
  };

  const handlePrint = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    try {
      if (reportType === 'daily') {
        await printDailyReportsSeparately();
      } else {
        window.print();
      }
    } catch (error) {
      console.error('Print error:', error);
    }
  };

  const printDailyReportsSeparately = async () => {
    const dailyGroups = getDataGroupedByDate();
    const iframes: HTMLIFrameElement[] = [];

    try {
      for (let i = 0; i < dailyGroups.length; i++) {
        const [date, dailyData] = dailyGroups[i];
        const dailyTotals = getDailyTotals(dailyData);
        const printContent = generateDailyReportHTML(date, dailyData, dailyTotals);

        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = 'none';
        iframe.style.visibility = 'hidden';
        document.body.appendChild(iframe);
        iframes.push(iframe);

        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
        if (!iframeDoc || !iframe.contentWindow) {
          console.error('Could not access iframe document');
          continue;
        }

        iframeDoc.open();
        iframeDoc.write(printContent);
        iframeDoc.close();

        await new Promise<void>((resolve) => {
          let resolved = false;

          const safeResolve = () => {
            if (!resolved) {
              resolved = true;
              resolve();
            }
          };

          const printHandler = () => {
            try {
              if (iframe.contentWindow && !resolved) {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
              }
            } catch (e) {
              console.error('Print error:', e);
            }
            setTimeout(safeResolve, 500);
          };

          if (iframeDoc.readyState === 'complete') {
            printHandler();
          } else {
            iframe.onload = printHandler;
            setTimeout(safeResolve, 5000);
          }
        });

        if (i < dailyGroups.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

      setTimeout(() => {
        iframes.forEach(iframe => {
          try {
            if (iframe.parentNode) {
              document.body.removeChild(iframe);
            }
          } catch (e) {
            console.error('Error removing iframe:', e);
          }
        });
      }, 2000);
    } catch (error) {
      console.error('Print process error:', error);
      iframes.forEach(iframe => {
        try {
          if (iframe.parentNode) {
            document.body.removeChild(iframe);
          }
        } catch (e) {
          console.error('Error removing iframe:', e);
        }
      });
    }
  };

  const generateDailyReportHTML = (date: string, dailyData: DailySalesData[], dailyTotals: { cash: number; card: number; total: number }) => {
    const locationRows = dailyData.map(item => `
      <tr>
        <td style="padding: 12px 8px; border-bottom: 1px solid #e5e7eb;">${item.location}</td>
        <td style="padding: 12px 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">${Math.round(item.cash_total).toLocaleString()} IQD</td>
        <td style="padding: 12px 8px; border-bottom: 1px solid #e5e7eb; text-align: right;">${Math.round(item.card_total).toLocaleString()} IQD</td>
        <td style="padding: 12px 8px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${Math.round(item.total).toLocaleString()} IQD</td>
      </tr>
    `).join('');

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>Daily Sales Report - ${date}</title>
          <style>
            @page {
              margin: 0.5cm;
              size: 80mm auto;
            }

            body {
              font-family: monospace;
              width: 80mm;
              margin: 0;
              padding: 16px;
            }

            h1 {
              font-size: 20px;
              font-weight: bold;
              margin: 0 0 8px 0;
            }

            .date {
              font-size: 18px;
              color: #000;
              font-weight: bold;
              margin-bottom: 16px;
            }

            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 16px;
            }

            th {
              text-align: left;
              padding: 8px;
              background: #f3f4f6;
              font-weight: 600;
              font-size: 12px;
              border-bottom: 2px solid #000;
            }

            td {
              padding: 12px 8px;
              border-bottom: 1px solid #e5e7eb;
              font-size: 14px;
            }

            .totals-section {
              margin-top: 24px;
              padding-top: 16px;
              border-top: 2px solid #000;
            }

            .total-row {
              display: flex;
              justify-content: space-between;
              padding: 8px 0;
              font-size: 15px;
              font-weight: bold;
            }

            .grand-total {
              font-size: 18px;
              margin-top: 8px;
              padding-top: 12px;
              border-top: 2px solid #000;
            }
          </style>
        </head>
        <body>
          <h1>Daily Sales Report</h1>
          <div class="date">${new Date(date + 'T00:00:00').toLocaleDateString('en-GB', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
          })}</div>

          <table>
            <thead>
              <tr>
                <th>Location</th>
                <th style="text-align: right;">Cash</th>
                <th style="text-align: right;">Card</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${locationRows}
            </tbody>
          </table>

          <div class="totals-section">
            <div class="total-row">
              <span>Total Cash:</span>
              <span>${Math.round(dailyTotals.cash).toLocaleString()} IQD</span>
            </div>
            <div class="total-row">
              <span>Total Card:</span>
              <span>${Math.round(dailyTotals.card).toLocaleString()} IQD</span>
            </div>
            <div class="total-row grand-total">
              <span>GRAND TOTAL:</span>
              <span>${Math.round(dailyTotals.total).toLocaleString()} IQD</span>
            </div>
          </div>
        </body>
      </html>
    `;
  };

  const getTotalsByLocation = () => {
    const totalsMap = new Map<string, { cash: number; card: number; total: number }>();

    salesData.forEach((item) => {
      if (!totalsMap.has(item.location)) {
        totalsMap.set(item.location, { cash: 0, card: 0, total: 0 });
      }
      const totals = totalsMap.get(item.location)!;
      totals.cash += item.cash_total;
      totals.card += item.card_total;
      totals.total += item.total;
    });

    return totalsMap;
  };

  const getGrandTotals = () => {
    return salesData.reduce(
      (acc, item) => ({
        cash: acc.cash + item.cash_total,
        card: acc.card + item.card_total,
        total: acc.total + item.total,
      }),
      { cash: 0, card: 0, total: 0 }
    );
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IQ', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatDateShort = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
    });
  };

  const getDataGroupedByDate = () => {
    const groupedByDate = new Map<string, DailySalesData[]>();

    salesData.forEach((item) => {
      if (!groupedByDate.has(item.date)) {
        groupedByDate.set(item.date, []);
      }
      groupedByDate.get(item.date)!.push(item);
    });

    return Array.from(groupedByDate.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  };

  const getDailyTotals = (dailyData: DailySalesData[]) => {
    return dailyData.reduce(
      (acc, item) => ({
        cash: acc.cash + item.cash_total,
        card: acc.card + item.card_total,
        total: acc.total + item.total,
      }),
      { cash: 0, card: 0, total: 0 }
    );
  };

  const locationTotals = getTotalsByLocation();
  const grandTotals = getGrandTotals();
  const dailyGroups = getDataGroupedByDate();

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow-md p-6 print:hidden">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Monthly Accounting</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="w-4 h-4 inline mr-1" />
              Start Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="w-4 h-4 inline mr-1" />
              End Date
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <MapPin className="w-4 h-4 inline mr-1" />
              Locations
            </label>
            <div className="flex gap-2 mb-2">
              <button
                type="button"
                onClick={selectAllLocations}
                className="text-sm px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={clearAllLocations}
                className="text-sm px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200"
              >
                Clear All
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {locations.map((location) => (
                <button
                  key={location.id}
                  type="button"
                  onClick={() => toggleLocation(location.id)}
                  className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                    selectedLocations.includes(location.id)
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  {location.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <label className="block text-sm font-medium text-gray-700 mb-3">
            <Printer className="w-4 h-4 inline mr-1" />
            Report Format
          </label>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="summary"
                checked={reportType === 'summary'}
                onChange={(e) => setReportType(e.target.value as 'summary' | 'daily')}
                className="w-4 h-4 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Summary Report (All in One)
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                value="daily"
                checked={reportType === 'daily'}
                onChange={(e) => setReportType(e.target.value as 'summary' | 'daily')}
                className="w-4 h-4 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm font-medium text-gray-700">
                Daily Reports (1 per Day)
              </span>
            </label>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={loadSalesData}
            disabled={loading}
            className="flex-1 bg-blue-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Loading...' : 'Generate Report'}
          </button>

          {salesData.length > 0 && (
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 bg-green-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-green-700 transition-colors"
            >
              <Printer className="w-5 h-5" />
              Print Report
            </button>
          )}
        </div>
      </div>

      {salesData.length > 0 && reportType === 'summary' && (
        <div className="bg-white rounded-lg shadow-md print:shadow-none">
          <div className="p-6 border-b print:border-b-2 print:border-black">
            <h3 className="text-xl font-bold text-gray-900 print:text-2xl">
              Sales Report
            </h3>
            <p className="text-gray-600 mt-1 print:text-black">
              Period: {formatDate(startDate)} - {formatDate(endDate)}
            </p>
            {selectedLocations.length > 0 && (
              <p className="text-gray-600 print:text-black">
                Locations: {locations.filter((l) => selectedLocations.includes(l.id)).map((l) => l.name).join(', ')}
              </p>
            )}
          </div>

          <div className="p-6 print:p-1">
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b-2 border-gray-300 print:border-b print:border-black">
                    <th className="text-left py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Date</th>
                    <th className="text-left py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Loc</th>
                    <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Cash</th>
                    <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">#</th>
                    <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Card</th>
                    <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">#</th>
                    <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {salesData.map((item, index) => (
                    <tr key={index} className="border-b border-gray-200 hover:bg-gray-50 print:hover:bg-white print:border-gray-400">
                      <td className="py-3 px-4 text-gray-900 print:py-1 print:px-0 print:text-black">
                        <span className="print:hidden">{formatDate(item.date)}</span>
                        <span className="hidden print:inline">{formatDateShort(item.date)}</span>
                      </td>
                      <td className="py-3 px-4 text-gray-900 font-medium print:py-1 print:px-0 print:text-black">{item.location}</td>
                      <td className="py-3 px-4 text-right text-gray-900 print:py-1 print:px-0 print:text-black">
                        <span className="print:hidden">{formatCurrency(item.cash_total)} IQD</span>
                        <span className="hidden print:inline">{formatCurrency(item.cash_total)}</span>
                      </td>
                      <td className="py-3 px-4 text-right text-gray-600 print:py-1 print:px-0 print:text-black">{item.cash_count}</td>
                      <td className="py-3 px-4 text-right text-gray-900 print:py-1 print:px-0 print:text-black">
                        <span className="print:hidden">{formatCurrency(item.card_total)} IQD</span>
                        <span className="hidden print:inline">{formatCurrency(item.card_total)}</span>
                      </td>
                      <td className="py-3 px-4 text-right text-gray-600 print:py-1 print:px-0 print:text-black">{item.card_count}</td>
                      <td className="py-3 px-4 text-right font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">
                        <span className="print:hidden">{formatCurrency(item.total)} IQD</span>
                        <span className="hidden print:inline">{formatCurrency(item.total)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {locationTotals.size > 1 && (
              <div className="mt-8 border-t-2 border-gray-300 pt-6 print:mt-2 print:pt-2 print:border-t print:border-black">
                <h4 className="text-lg font-bold text-gray-900 mb-4 print:text-xs print:mb-1 print:text-black">Totals by Location</h4>
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-gray-300 print:border-b print:border-black">
                        <th className="text-left py-2 px-4 font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">Location</th>
                        <th className="text-right py-2 px-4 font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">Cash</th>
                        <th className="text-right py-2 px-4 font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">Card</th>
                        <th className="text-right py-2 px-4 font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from(locationTotals.entries()).map(([location, totals]) => (
                        <tr key={location} className="border-b border-gray-200 print:border-gray-400">
                          <td className="py-2 px-4 text-gray-900 font-medium print:py-1 print:px-0 print:text-black">{location}</td>
                          <td className="py-2 px-4 text-right text-gray-900 print:py-1 print:px-0 print:text-black">
                            <span className="print:hidden">{formatCurrency(totals.cash)} IQD</span>
                            <span className="hidden print:inline">{formatCurrency(totals.cash)}</span>
                          </td>
                          <td className="py-2 px-4 text-right text-gray-900 print:py-1 print:px-0 print:text-black">
                            <span className="print:hidden">{formatCurrency(totals.card)} IQD</span>
                            <span className="hidden print:inline">{formatCurrency(totals.card)}</span>
                          </td>
                          <td className="py-2 px-4 text-right font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">
                            <span className="print:hidden">{formatCurrency(totals.total)} IQD</span>
                            <span className="hidden print:inline">{formatCurrency(totals.total)}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="mt-8 border-t-2 border-gray-900 pt-6 print:mt-2 print:pt-2 print:border-t-2 print:border-black">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 print:grid-cols-1 print:gap-1">
                <div className="text-center print:text-left print:flex print:justify-between">
                  <p className="text-sm text-gray-600 mb-1 print:text-black print:mb-0 print:font-semibold">Total Cash Sales</p>
                  <p className="text-2xl font-bold text-green-600 print:text-xs print:text-black">
                    {formatCurrency(grandTotals.cash)} IQD
                  </p>
                </div>
                <div className="text-center print:text-left print:flex print:justify-between">
                  <p className="text-sm text-gray-600 mb-1 print:text-black print:mb-0 print:font-semibold">Total Card Sales</p>
                  <p className="text-2xl font-bold text-blue-600 print:text-xs print:text-black">
                    {formatCurrency(grandTotals.card)} IQD
                  </p>
                </div>
                <div className="text-center md:col-span-2 print:text-left print:flex print:justify-between print:border-t print:border-black print:pt-1 print:mt-1">
                  <p className="text-sm text-gray-600 mb-1 print:text-black print:mb-0 print:font-bold">Grand Total</p>
                  <p className="text-3xl font-bold text-gray-900 print:text-sm print:text-black">
                    {formatCurrency(grandTotals.total)} IQD
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {salesData.length > 0 && reportType === 'daily' && (
        <div className="space-y-0 daily-reports-container">
          {dailyGroups.map(([date, dailyData]) => {
            const dailyTotals = getDailyTotals(dailyData);
            return (
              <div
                key={date}
                className="bg-white rounded-lg shadow-md print:shadow-none daily-report-page"
              >
                <div className="p-6 border-b print:border-b-2 print:border-black">
                  <h3 className="text-xl font-bold text-gray-900 print:text-2xl">
                    Daily Sales Report
                  </h3>
                  <p className="text-gray-600 mt-1 print:text-black">
                    Date: {formatDate(date)}
                  </p>
                  {selectedLocations.length > 0 && (
                    <p className="text-gray-600 print:text-black">
                      Locations: {locations.filter((l) => selectedLocations.includes(l.id)).map((l) => l.name).join(', ')}
                    </p>
                  )}
                </div>

                <div className="p-6 print:p-1">
                  <div className="overflow-x-auto print:overflow-visible">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr className="border-b-2 border-gray-300 print:border-b print:border-black">
                          <th className="text-left py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Location</th>
                          <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Cash</th>
                          <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">#</th>
                          <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Card</th>
                          <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">#</th>
                          <th className="text-right py-3 px-4 font-semibold text-gray-900 print:text-black print:py-1 print:px-0">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dailyData.map((item, index) => (
                          <tr key={index} className="border-b border-gray-200 hover:bg-gray-50 print:hover:bg-white print:border-gray-400">
                            <td className="py-3 px-4 text-gray-900 font-medium print:py-1 print:px-0 print:text-black">{item.location}</td>
                            <td className="py-3 px-4 text-right text-gray-900 print:py-1 print:px-0 print:text-black">
                              <span className="print:hidden">{formatCurrency(item.cash_total)} IQD</span>
                              <span className="hidden print:inline">{formatCurrency(item.cash_total)}</span>
                            </td>
                            <td className="py-3 px-4 text-right text-gray-600 print:py-1 print:px-0 print:text-black">{item.cash_count}</td>
                            <td className="py-3 px-4 text-right text-gray-900 print:py-1 print:px-0 print:text-black">
                              <span className="print:hidden">{formatCurrency(item.card_total)} IQD</span>
                              <span className="hidden print:inline">{formatCurrency(item.card_total)}</span>
                            </td>
                            <td className="py-3 px-4 text-right text-gray-600 print:py-1 print:px-0 print:text-black">{item.card_count}</td>
                            <td className="py-3 px-4 text-right font-semibold text-gray-900 print:py-1 print:px-0 print:text-black">
                              <span className="print:hidden">{formatCurrency(item.total)} IQD</span>
                              <span className="hidden print:inline">{formatCurrency(item.total)}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-8 border-t-2 border-gray-900 pt-6 print:mt-2 print:pt-2 print:border-t-2 print:border-black">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6 print:grid-cols-1 print:gap-1">
                      <div className="text-center print:text-left print:flex print:justify-between">
                        <p className="text-sm text-gray-600 mb-1 print:text-black print:mb-0 print:font-semibold">Total Cash Sales</p>
                        <p className="text-2xl font-bold text-green-600 print:text-xs print:text-black">
                          {formatCurrency(dailyTotals.cash)} IQD
                        </p>
                      </div>
                      <div className="text-center print:text-left print:flex print:justify-between">
                        <p className="text-sm text-gray-600 mb-1 print:text-black print:mb-0 print:font-semibold">Total Card Sales</p>
                        <p className="text-2xl font-bold text-blue-600 print:text-xs print:text-black">
                          {formatCurrency(dailyTotals.card)} IQD
                        </p>
                      </div>
                      <div className="text-center md:col-span-2 print:text-left print:flex print:justify-between print:border-t print:border-black print:pt-1 print:mt-1">
                        <p className="text-sm text-gray-600 mb-1 print:text-black print:mb-0 print:font-bold">Daily Total</p>
                        <p className="text-3xl font-bold text-gray-900 print:text-sm print:text-black">
                          {formatCurrency(dailyTotals.total)} IQD
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && salesData.length === 0 && startDate && endDate && (
        <div className="bg-white rounded-lg shadow-md p-12 text-center print:hidden">
          <p className="text-gray-500 text-lg">
            No sales data found for the selected period and locations.
          </p>
          <p className="text-gray-400 mt-2">
            Try adjusting your date range or location selection.
          </p>
        </div>
      )}

      <style>{`
        @media print {
          @page {
            margin: 0.5cm;
            size: 80mm auto;
          }

          html, body {
            width: 80mm;
            overflow: visible !important;
          }

          * {
            overflow: visible !important;
          }

          body * {
            visibility: hidden;
          }

          .print\\:shadow-none,
          .print\\:shadow-none * {
            visibility: visible;
          }

          .print\\:shadow-none {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }

          .daily-reports-container,
          .daily-reports-container * {
            visibility: visible;
          }

          .daily-reports-container {
            position: static !important;
          }

          .daily-report-page {
            position: static !important;
            page-break-after: always;
            margin-bottom: 0;
          }

          .daily-report-page:last-child {
            page-break-after: auto;
          }

          .print\\:hidden {
            display: none !important;
          }

          .overflow-x-auto {
            overflow: visible !important;
          }

          table {
            page-break-inside: auto;
            font-size: 14px !important;
            width: 100% !important;
            table-layout: fixed !important;
            font-weight: bold !important;
          }

          th, td {
            padding: 4px 2px !important;
            font-size: 13px !important;
            word-wrap: break-word !important;
            overflow-wrap: break-word !important;
            font-weight: bold !important;
          }

          tr {
            page-break-inside: avoid;
            page-break-after: auto;
          }

          thead {
            display: table-header-group;
          }

          tfoot {
            display: table-footer-group;
          }

          h3 {
            font-size: 20px !important;
            font-weight: bold !important;
          }

          p {
            font-size: 14px !important;
            font-weight: bold !important;
          }

          .grid {
            font-size: 15px !important;
            font-weight: bold !important;
          }
        }
      `}</style>
    </div>
  );
}
