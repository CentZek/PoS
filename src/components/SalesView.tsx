import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import * as Icons from 'lucide-react';

interface Receipt {
  id: string;
  receipt_number: string;
  cashier_id: string;
  cashier_username: string;
  shift: string;
  location: string;
  total_amount: number;
  items_count: number;
  created_at: string;
}

interface ReceiptItem {
  id: string;
  receipt_id: string;
  item_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

interface ReceiptWithItems extends Receipt {
  items?: ReceiptItem[];
}

export default function SalesView() {
  const [receipts, setReceipts] = useState<ReceiptWithItems[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptWithItems | null>(null);
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('');
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>('');
  const [selectedCashierFilter, setSelectedCashierFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [cashiers, setCashiers] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(50);
  const [stats, setStats] = useState({ total_receipts: 0, total_items: 0, total_revenue: 0 });

  useEffect(() => {
    loadCashiers();
    loadReceipts();
    updateStats();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
    loadReceipts();
    updateStats();
  }, [selectedLocationFilter, selectedShiftFilter, selectedCashierFilter, dateFrom, dateTo]);

  useEffect(() => {
    loadReceipts();
  }, [currentPage]);

  const loadCashiers = async () => {
    const { data } = await supabase
      .from('user_profiles')
      .select('username')
      .order('username');
    if (data) {
      setCashiers(data.map(p => p.username));
    }
  };

  const loadReceipts = async () => {
    setLoading(true);
    try {
      const from = (currentPage - 1) * pageSize;
      const to = from + pageSize - 1;

      let query = supabase
        .from('receipts')
        .select('*', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(from, to);

      if (selectedLocationFilter) {
        query = query.eq('location', selectedLocationFilter);
      }

      if (selectedShiftFilter) {
        query = query.eq('shift', selectedShiftFilter);
      }

      if (selectedCashierFilter) {
        query = query.eq('cashier_username', selectedCashierFilter);
      }

      if (dateFrom) {
        query = query.gte('created_at', new Date(dateFrom).toISOString());
      }

      if (dateTo) {
        const endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
        query = query.lte('created_at', endDate.toISOString());
      }

      const { data, count, error } = await query;

      if (error) throw error;

      if (data) {
        setReceipts(data);
        setTotalCount(count || 0);
      }
    } catch (error) {
      console.error('Error loading receipts:', error);
    } finally {
      setLoading(false);
    }
  };

  const updateStats = async () => {
    try {
      const params: any = {};
      if (selectedLocationFilter) params.p_location = selectedLocationFilter;
      if (selectedShiftFilter) params.p_shift = selectedShiftFilter;
      if (selectedCashierFilter) params.p_cashier_username = selectedCashierFilter;
      if (dateFrom) params.p_date_from = new Date(dateFrom).toISOString();
      if (dateTo) {
        const endDate = new Date(dateTo);
        endDate.setHours(23, 59, 59, 999);
        params.p_date_to = endDate.toISOString();
      }

      const { data, error } = await supabase.rpc('get_receipt_stats', params);

      if (!error && data && data.length > 0) {
        setStats(data[0]);
      }
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const loadReceiptDetails = async (receipt: Receipt) => {
    const { data } = await supabase
      .from('receipt_items')
      .select('*')
      .eq('receipt_id', receipt.id)
      .order('created_at', { ascending: true });

    if (data) {
      setSelectedReceipt({
        ...receipt,
        items: data,
      });
    }
  };

  const totalPages = Math.ceil(totalCount / pageSize);
  const locations = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7'];
  const shifts = ['A', 'B', 'C'];

  return (
    <div className="h-full bg-gray-50 flex flex-col overflow-hidden">
      <div className="bg-white border-b shadow-sm flex-shrink-0">
        <div className="px-6 py-4">
          <h1 className="text-3xl font-bold text-gray-900">Receipt History</h1>
        </div>
      </div>

      <div className="p-6 flex-1 overflow-y-auto">
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Filters</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
              <select
                value={selectedLocationFilter}
                onChange={e => setSelectedLocationFilter(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Locations</option>
                {locations.map(loc => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Shift</label>
              <select
                value={selectedShiftFilter}
                onChange={e => setSelectedShiftFilter(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Shifts</option>
                {shifts.map(shift => (
                  <option key={shift} value={shift}>
                    Shift {shift} ({shift === 'A' ? 'Morning' : shift === 'B' ? 'Afternoon' : 'Night'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Cashier</label>
              <select
                value={selectedCashierFilter}
                onChange={e => setSelectedCashierFilter(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">All Cashiers</option>
                {cashiers.map(cashier => (
                  <option key={cashier} value={cashier}>
                    {cashier}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">From Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">To Date</label>
              <input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">Total Receipts</p>
                <p className="text-2xl font-bold text-gray-900">{parseInt(String(stats.total_receipts)) || 0}</p>
              </div>
              <Icons.Receipt className="w-8 h-8 text-blue-600" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">Total Items Sold</p>
                <p className="text-2xl font-bold text-gray-900">{parseInt(String(stats.total_items)) || 0}</p>
              </div>
              <Icons.Package className="w-8 h-8 text-green-600" />
            </div>
          </div>
          <div className="bg-white p-6 rounded-lg shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 mb-1">Total Revenue</p>
                <p className="text-2xl font-bold text-gray-900">${parseFloat(String(stats.total_revenue || 0)).toFixed(2)}</p>
              </div>
              <Icons.DollarSign className="w-8 h-8 text-orange-600" />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-gray-400">Loading...</div>
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow-sm overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Receipt #</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Cashier</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Location</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Shift</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Date</th>
                  <th className="px-6 py-3 text-center text-sm font-semibold text-gray-900">Items</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">Total</th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {receipts.map(receipt => (
                  <tr key={receipt.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-gray-900 font-mono text-sm font-semibold">{receipt.receipt_number}</td>
                    <td className="px-6 py-4 text-gray-900 font-medium">{receipt.cashier_username}</td>
                    <td className="px-6 py-4 text-gray-600">{receipt.location}</td>
                    <td className="px-6 py-4">
                      <span className="px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
                        {receipt.shift === 'A' ? 'Morning' : receipt.shift === 'B' ? 'Afternoon' : 'Night'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-600 text-sm">
                      {new Date(receipt.created_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-center text-gray-900 font-semibold">
                      {receipt.items_count}
                    </td>
                    <td className="px-6 py-4 text-right font-bold text-gray-900">
                      ${parseFloat(String(receipt.total_amount)).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => loadReceiptDetails(receipt)}
                        className="text-blue-600 hover:text-blue-700 font-medium"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="px-6 py-4 border-t flex items-center justify-between bg-gray-50">
                <div className="text-sm text-gray-600">
                  Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, totalCount)} of {totalCount} receipts
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed font-medium text-gray-700"
                  >
                    Previous
                  </button>
                  <div className="flex items-center gap-2">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }
                      return (
                        <button
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          className={`px-4 py-2 rounded-lg font-medium ${
                            currentPage === pageNum
                              ? 'bg-blue-600 text-white'
                              : 'border border-gray-300 hover:bg-gray-100 text-gray-700'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed font-medium text-gray-700"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedReceipt && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto">
            <div className="p-6 border-b flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">Receipt Details</h2>
              <button
                onClick={() => setSelectedReceipt(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <Icons.X className="w-6 h-6" />
              </button>
            </div>
            <div className="p-6">
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-sm text-gray-600">Receipt Number</p>
                  <p className="font-mono font-bold text-gray-900">{selectedReceipt.receipt_number}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Cashier</p>
                  <p className="font-semibold text-gray-900">{selectedReceipt.cashier_username}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Location</p>
                  <p className="font-semibold text-gray-900">{selectedReceipt.location}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Shift</p>
                  <p className="font-semibold text-gray-900">
                    {selectedReceipt.shift === 'A' ? 'Morning' : selectedReceipt.shift === 'B' ? 'Afternoon' : 'Night'}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-sm text-gray-600">Date & Time</p>
                  <p className="font-semibold text-gray-900">
                    {new Date(selectedReceipt.created_at).toLocaleString()}
                  </p>
                </div>
              </div>

              <h3 className="text-lg font-semibold text-gray-900 mb-3">Items</h3>
              <div className="space-y-2 mb-6">
                {selectedReceipt.items?.map(item => (
                  <div key={item.id} className="flex justify-between items-center bg-gray-50 p-3 rounded-lg">
                    <div>
                      <p className="font-semibold text-gray-900">{item.item_name}</p>
                      <p className="text-sm text-gray-600">
                        ${parseFloat(String(item.unit_price)).toFixed(2)} × {item.quantity}
                      </p>
                    </div>
                    <p className="font-bold text-gray-900">
                      ${parseFloat(String(item.subtotal)).toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="border-t pt-4 space-y-2">
                <div className="flex justify-between text-xl font-bold text-gray-900">
                  <span>Total:</span>
                  <span>${parseFloat(String(selectedReceipt.total_amount)).toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
