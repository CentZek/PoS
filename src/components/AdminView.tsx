import { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { Location, Category, Item, LocationItem } from '../types';
import * as Icons from 'lucide-react';
import MonthlyAccountingTab from './MonthlyAccountingTab';

type Tab = 'locations' | 'categories' | 'items' | 'assignments' | 'receipts' | 'exchange_rates' | 'users' | 'analytics' | 'monthly_accounting';

export default function AdminView() {
  const [activeTab, setActiveTab] = useState<Tab>('receipts');
  const [locations, setLocations] = useState<Location[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string>('');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    const [locationsRes, categoriesRes, itemsRes] = await Promise.all([
      supabase.from('locations').select('*').is('deleted_at', null).order('name'),
      supabase.from('categories').select('*').is('deleted_at', null).order('sort_order'),
      supabase.from('items').select('*, categories(name)').is('deleted_at', null).order('name'),
    ]);

    if (locationsRes.data) setLocations(locationsRes.data);
    if (categoriesRes.data) setCategories(categoriesRes.data);
    if (itemsRes.data) setItems(itemsRes.data);
  };

  return (
    <div className="h-full bg-gray-50 flex flex-col overflow-hidden">
      <div className="bg-white border-b shadow-sm flex-shrink-0">
        <div className="px-6 py-4">
          <h1 className="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
        </div>
        <div className="px-6 flex gap-2 border-t overflow-x-auto">
          {[
            { id: 'receipts', label: 'Receipts', icon: Icons.Receipt },
            { id: 'monthly_accounting', label: 'Monthly Accounting', icon: Icons.Calendar },
            { id: 'analytics', label: 'Analytics', icon: Icons.BarChart3 },
            { id: 'users', label: 'Users', icon: Icons.Users },
            { id: 'exchange_rates', label: 'Exchange Rates', icon: Icons.DollarSign },
            { id: 'locations', label: 'Locations', icon: Icons.Store },
            { id: 'categories', label: 'Categories', icon: Icons.Layers },
            { id: 'items', label: 'Items', icon: Icons.Package },
            { id: 'assignments', label: 'Assignments', icon: Icons.Link },
          ].map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as Tab)}
                className={`flex items-center gap-2 px-6 py-4 font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-6 flex-1 overflow-y-auto">
        {activeTab === 'receipts' && <ReceiptsTab />}
        {activeTab === 'monthly_accounting' && <MonthlyAccountingTab />}
        {activeTab === 'analytics' && <AnalyticsTab locations={locations} categories={categories} items={items} />}
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'exchange_rates' && <ExchangeRatesTab />}
        {activeTab === 'locations' && <LocationsTab locations={locations} onRefresh={loadData} />}
        {activeTab === 'categories' && <CategoriesTab categories={categories} onRefresh={loadData} />}
        {activeTab === 'items' && <ItemsTab items={items} categories={categories} onRefresh={loadData} />}
        {activeTab === 'assignments' && (
          <AssignmentsTab locations={locations} categories={categories} items={items} onRefresh={loadData} />
        )}
      </div>
    </div>
  );
}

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

function ReceiptsTab() {
  const [receipts, setReceipts] = useState<ReceiptWithItems[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptWithItems | null>(null);
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('');
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>('');
  const [selectedCashierFilter, setSelectedCashierFilter] = useState<string>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [cashiers, setCashiers] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pageSize] = useState(50);

  const locations = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7'];
  const shifts = ['A', 'B', 'C'];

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
      alert('Failed to load receipts. Please try again.');
    } finally {
      setLoading(false);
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

  const deleteReceipt = async (receiptId: string) => {
    try {
      const { error } = await supabase
        .from('receipts')
        .delete()
        .eq('id', receiptId);

      if (error) throw error;

      setDeleteConfirm(null);
      loadReceipts();
      updateStats();
      alert('Receipt deleted successfully');
    } catch (error) {
      console.error('Error deleting receipt:', error);
      alert('Error deleting receipt. Please try again.');
    }
  };

  const [stats, setStats] = useState({ total_receipts: 0, total_items: 0, total_revenue: 0 });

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

  const totalPages = Math.ceil(totalCount / pageSize);

  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const locationFilter = selectedLocationFilter ? ` - Location: ${selectedLocationFilter}` : '';
    const shiftFilter = selectedShiftFilter ? ` - Shift: ${selectedShiftFilter}` : '';
    const cashierFilter = selectedCashierFilter ? ` - Cashier: ${selectedCashierFilter}` : '';
    const dateRange = dateFrom || dateTo ? ` - Date Range: ${dateFrom || 'All'} to ${dateTo || 'All'}` : '';

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Sales Report</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; }
          h1 { color: #1f2937; margin-bottom: 10px; }
          .filters { color: #6b7280; font-size: 14px; margin-bottom: 20px; }
          .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-bottom: 30px; }
          .stat-card { border: 1px solid #e5e7eb; padding: 15px; border-radius: 8px; }
          .stat-label { color: #6b7280; font-size: 14px; margin-bottom: 5px; }
          .stat-value { color: #1f2937; font-size: 24px; font-weight: bold; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th { background: #f3f4f6; padding: 12px; text-align: left; border-bottom: 2px solid #e5e7eb; }
          td { padding: 12px; border-bottom: 1px solid #e5e7eb; }
          tr:hover { background: #f9fafb; }
          .total { text-align: right; font-weight: bold; }
          @media print {
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <h1>Sales Report</h1>
        <div class="filters">
          <strong>Filters:</strong> ${locationFilter}${shiftFilter}${cashierFilter}${dateRange}
          <br><strong>Generated:</strong> ${new Date().toLocaleString()}
        </div>

        <div class="stats">
          <div class="stat-card">
            <div class="stat-label">Total Receipts</div>
            <div class="stat-value">${parseInt(String(stats.total_receipts)) || 0}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Total Items Sold</div>
            <div class="stat-value">${parseInt(String(stats.total_items)) || 0}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Total Revenue</div>
            <div class="stat-value">$${parseFloat(String(stats.total_revenue || 0)).toFixed(2)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Receipt #</th>
              <th>Cashier</th>
              <th>Location</th>
              <th>Shift</th>
              <th>Date</th>
              <th style="text-align: center;">Items</th>
              <th style="text-align: right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${receipts.map(receipt => `
              <tr>
                <td style="font-family: monospace;">${receipt.receipt_number}</td>
                <td>${receipt.cashier_username}</td>
                <td>${receipt.location}</td>
                <td>${receipt.shift === 'A' ? 'Morning' : receipt.shift === 'B' ? 'Afternoon' : 'Night'}</td>
                <td>${new Date(receipt.created_at).toLocaleString()}</td>
                <td style="text-align: center;">${receipt.items_count}</td>
                <td style="text-align: right; font-weight: bold;">$${parseFloat(String(receipt.total_amount)).toFixed(2)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div style="margin-top: 20px; text-align: right;">
          <button onclick="window.print()" style="padding: 10px 20px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 16px;">
            Print Report
          </button>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Receipt Management</h2>
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium"
        >
          <Icons.Printer className="w-5 h-5" />
          Print Report
        </button>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Filters</h3>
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
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => loadReceiptDetails(receipt)}
                        className="text-blue-600 hover:text-blue-700 font-medium text-sm"
                      >
                        View
                      </button>
                      <button
                        onClick={() => setDeleteConfirm(receipt.id)}
                        className="text-red-600 hover:text-red-700 font-medium text-sm"
                      >
                        Delete
                      </button>
                    </div>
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

      {deleteConfirm && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">Confirm Delete</h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this receipt? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg font-medium"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteReceipt(deleteConfirm)}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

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

interface UserProfile {
  id: string;
  username: string;
  role: string;
  created_at: string;
}

function UsersTab() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [resettingUser, setResettingUser] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', role: 'cashier' });
  const [deletingUser, setDeletingUser] = useState<string | null>(null);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (data) {
        setUsers(data);
      }
    } catch (error) {
      console.error('Error loading users:', error);
      alert('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (userId: string) => {
    if (!newPassword) {
      alert('Please enter a new password');
      return;
    }

    if (newPassword.length < 6) {
      alert('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reset-passwords`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId,
          newPassword,
        }),
      });

      const result = await response.json();

      if (!response.ok || result.error) {
        throw new Error(result.error || 'Failed to reset password');
      }

      alert('Password updated successfully');
      setResettingUser(null);
      setNewPassword('');
    } catch (error: any) {
      console.error('Error resetting password:', error);
      alert(`Failed to reset password: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async () => {
    if (!newUser.username || !newUser.password) {
      alert('Please enter both username and password');
      return;
    }

    if (newUser.password.length < 6) {
      alert('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/create-users`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          users: [{
            username: newUser.username,
            password: newUser.password,
            role: newUser.role
          }]
        }),
      });

      const result = await response.json();

      if (!response.ok || result.error) {
        throw new Error(result.error || 'Failed to create user');
      }

      alert('User created successfully');
      setShowCreateForm(false);
      setNewUser({ username: '', password: '', role: 'cashier' });
      loadUsers();
    } catch (error: any) {
      console.error('Error creating user:', error);
      alert(`Failed to create user: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setLoading(true);
    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-cashiers`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userIds: [userId]
        }),
      });

      const result = await response.json();

      if (!response.ok || result.error) {
        throw new Error(result.error || 'Failed to delete user');
      }

      alert('User deleted successfully');
      setDeletingUser(null);
      loadUsers();
    } catch (error: any) {
      console.error('Error deleting user:', error);
      alert(`Failed to delete user: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-900">User Management</h2>
        <button
          onClick={() => setShowCreateForm(!showCreateForm)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium"
        >
          <Icons.Plus className="w-5 h-5" />
          Create User
        </button>
      </div>

      {showCreateForm && (
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Create New User</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
              <input
                type="text"
                value={newUser.username}
                onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter username"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <input
                type="text"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter password (min 6 characters)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="cashier">Cashier</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="flex gap-3">
              <button
                onClick={handleCreateUser}
                disabled={loading}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {loading ? 'Creating...' : 'Create User'}
              </button>
              <button
                onClick={() => {
                  setShowCreateForm(false);
                  setNewUser({ username: '', password: '', role: 'cashier' });
                }}
                disabled={loading}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg font-medium disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {loading && !resettingUser && !deletingUser ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-gray-400">Loading...</div>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Username</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Role</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">Created</th>
                <th className="px-6 py-3 text-right text-sm font-semibold text-gray-900">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map(user => (
                <tr key={user.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <Icons.User className="w-5 h-5 text-gray-400" />
                      <span className="font-semibold text-gray-900">{user.username}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-medium ${
                        user.role === 'admin'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-600 text-sm">
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex gap-3 justify-end">
                      <button
                        onClick={() => setResettingUser(user.id)}
                        disabled={loading}
                        className="text-blue-600 hover:text-blue-700 font-medium text-sm disabled:opacity-50"
                      >
                        Reset Password
                      </button>
                      {user.username !== 'admin' && (
                        <button
                          onClick={() => setDeletingUser(user.id)}
                          disabled={loading}
                          className="text-red-600 hover:text-red-700 font-medium text-sm disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {resettingUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">Reset Password</h3>
            <p className="text-gray-600 mb-4">
              Enter a new password for{' '}
              <span className="font-semibold">
                {users.find(u => u.id === resettingUser)?.username}
              </span>
            </p>
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                New Password
              </label>
              <input
                type="text"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="Enter new password"
                autoFocus
              />
              <p className="text-xs text-gray-500 mt-1">Minimum 6 characters</p>
            </div>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setResettingUser(null);
                  setNewPassword('');
                }}
                disabled={loading}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handlePasswordReset(resettingUser)}
                disabled={loading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {loading ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-xl font-bold text-gray-900 mb-4">Confirm Delete</h3>
            <p className="text-gray-600 mb-4">
              Are you sure you want to delete{' '}
              <span className="font-semibold">
                {users.find(u => u.id === deletingUser)?.username}
              </span>
              ? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setDeletingUser(null)}
                disabled={loading}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteUser(deletingUser)}
                disabled={loading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {loading ? 'Deleting...' : 'Delete User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LocationsTab({ locations, onRefresh }: { locations: Location[]; onRefresh: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', address: '', default_price_tier: 1 });
  const [editingLocation, setEditingLocation] = useState<string | null>(null);
  const [editingDiscounts, setEditingDiscounts] = useState<string | null>(null);
  const [discountFormData, setDiscountFormData] = useState({
    discount_1_percentage: 15,
    discount_1_enabled: false,
    discount_2_percentage: 50,
    discount_2_enabled: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('locations').insert(formData);
    if (!error) {
      setFormData({ name: '', address: '', default_price_tier: 1 });
      setShowForm(false);
      onRefresh();
    }
  };

  const handleUpdatePriceTier = async (locationId: string, newTier: number) => {
    const { error } = await supabase
      .from('locations')
      .update({ default_price_tier: newTier })
      .eq('id', locationId);

    if (!error) {
      setEditingLocation(null);
      onRefresh();
    }
  };

  const handleEditDiscounts = (location: Location) => {
    setEditingDiscounts(location.id);
    setDiscountFormData({
      discount_1_percentage: location.discount_1_percentage,
      discount_1_enabled: location.discount_1_enabled,
      discount_2_percentage: location.discount_2_percentage,
      discount_2_enabled: location.discount_2_enabled,
    });
  };

  const handleSaveDiscounts = async (locationId: string) => {
    if (discountFormData.discount_1_percentage < 0 || discountFormData.discount_1_percentage > 100) {
      alert('Discount 1 percentage must be between 0 and 100');
      return;
    }
    if (discountFormData.discount_2_percentage < 0 || discountFormData.discount_2_percentage > 100) {
      alert('Discount 2 percentage must be between 0 and 100');
      return;
    }

    const { error } = await supabase
      .from('locations')
      .update(discountFormData)
      .eq('id', locationId);

    if (!error) {
      setEditingDiscounts(null);
      onRefresh();
    } else {
      alert('Failed to update discounts: ' + error.message);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Locations</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
        >
          <Icons.Plus className="w-5 h-5" />
          Add Location
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-sm mb-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
            <input
              type="text"
              value={formData.address}
              onChange={e => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Default Price Tier</label>
            <select
              value={formData.default_price_tier}
              onChange={e => setFormData({ ...formData, default_price_tier: parseInt(e.target.value) })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value={1}>Price 1 (Main Price)</option>
              <option value={2}>Price 2 (Alternative Price)</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">Cashiers will use this price tier by default at this location. Staff pricing is always available via toggle.</p>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg">
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4">
        {locations.map(location => (
          <div key={location.id} className="bg-white p-6 rounded-lg shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{location.name}</h3>
                <p className="text-gray-600">{location.address}</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-sm font-medium ${
                    location.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {location.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3 pt-3 border-t">
              <label className="text-sm font-medium text-gray-700">Default Price Tier:</label>
              {editingLocation === location.id ? (
                <div className="flex items-center gap-2">
                  <select
                    value={location.default_price_tier}
                    onChange={(e) => handleUpdatePriceTier(location.id, parseInt(e.target.value))}
                    className="px-3 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  >
                    <option value={1}>Price 1 (Main Price)</option>
                    <option value={2}>Price 2 (Alternative Price)</option>
                  </select>
                  <button
                    onClick={() => setEditingLocation(null)}
                    className="text-gray-500 hover:text-gray-700"
                  >
                    <Icons.X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-lg text-sm font-medium">
                    {location.default_price_tier === 1 ? 'Price 1 (Main)' : 'Price 2 (Alternative)'}
                  </span>
                  <button
                    onClick={() => setEditingLocation(location.id)}
                    className="text-blue-600 hover:text-blue-700"
                  >
                    <Icons.Edit2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="pt-3 border-t mt-3">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-medium text-gray-700">Discounts</label>
                {editingDiscounts !== location.id && (
                  <button
                    onClick={() => handleEditDiscounts(location)}
                    className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                  >
                    <Icons.Edit2 className="w-4 h-4" />
                    Edit
                  </button>
                )}
              </div>

              {editingDiscounts === location.id ? (
                <div className="space-y-3 bg-gray-50 p-4 rounded-lg">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-gray-600 block mb-1">Discount 1 (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={discountFormData.discount_1_percentage}
                        onChange={(e) => setDiscountFormData({ ...discountFormData, discount_1_percentage: parseFloat(e.target.value) })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={discountFormData.discount_1_enabled}
                          onChange={(e) => setDiscountFormData({ ...discountFormData, discount_1_enabled: e.target.checked })}
                          className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="text-sm font-medium text-gray-700">Enabled</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-gray-600 block mb-1">Discount 2 (%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={discountFormData.discount_2_percentage}
                        onChange={(e) => setDiscountFormData({ ...discountFormData, discount_2_percentage: parseFloat(e.target.value) })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={discountFormData.discount_2_enabled}
                          onChange={(e) => setDiscountFormData({ ...discountFormData, discount_2_enabled: e.target.checked })}
                          className="w-4 h-4 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
                        />
                        <span className="text-sm font-medium text-gray-700">Enabled</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => handleSaveDiscounts(location.id)}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium flex items-center gap-1"
                    >
                      <Icons.Check className="w-4 h-4" />
                      Save
                    </button>
                    <button
                      onClick={() => setEditingDiscounts(null)}
                      className="px-4 py-2 bg-gray-300 hover:bg-gray-400 text-gray-700 rounded-lg text-sm font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-xs text-gray-600 mb-1">Discount 1</div>
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-gray-900">{location.discount_1_percentage}%</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        location.discount_1_enabled ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'
                      }`}>
                        {location.discount_1_enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-xs text-gray-600 mb-1">Discount 2</div>
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-gray-900">{location.discount_2_percentage}%</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        location.discount_2_enabled ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-600'
                      }`}>
                        {location.discount_2_enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CategoriesTab({ categories, onRefresh }: { categories: Category[]; onRefresh: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({ name: '', color: '#3b82f6' });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const { error } = await supabase.from('categories').insert({
        name: formData.name,
        color: formData.color,
        sort_order: categories.length,
      });

      if (error) {
        console.error('Error creating category:', error);
        alert('Failed to create category: ' + error.message);
        return;
      }

      setFormData({ name: '', color: '#3b82f6' });
      setShowForm(false);
      onRefresh();
    } catch (error) {
      console.error('Error creating category:', error);
      alert('An error occurred while creating category');
    }
  };

  const moveCategory = async (categoryId: string, direction: 'up' | 'down') => {
    const sortedCategories = [...categories].sort((a, b) => a.sort_order - b.sort_order);
    const currentIndex = sortedCategories.findIndex(c => c.id === categoryId);

    if (currentIndex === -1) return;
    if (direction === 'up' && currentIndex === 0) return;
    if (direction === 'down' && currentIndex === sortedCategories.length - 1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    const currentCategory = sortedCategories[currentIndex];
    const targetCategory = sortedCategories[targetIndex];

    const updates = [
      supabase.from('categories').update({ sort_order: targetCategory.sort_order }).eq('id', currentCategory.id),
      supabase.from('categories').update({ sort_order: currentCategory.sort_order }).eq('id', targetCategory.id),
    ];

    await Promise.all(updates);
    onRefresh();
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Categories</h2>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
        >
          <Icons.Plus className="w-5 h-5" />
          Add Category
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-sm mb-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
            <input
              type="color"
              value={formData.color}
              onChange={e => setFormData({ ...formData, color: e.target.value })}
              className="w-full h-12 border border-gray-300 rounded-lg"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg">
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {[...categories].sort((a, b) => a.sort_order - b.sort_order).map((category, index) => (
          <div key={category.id} className="bg-white p-4 rounded-lg shadow-sm flex items-center gap-4">
            <div className="flex flex-col gap-1">
              <button
                onClick={() => moveCategory(category.id, 'up')}
                disabled={index === 0}
                className="p-1 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Icons.ChevronUp className="w-5 h-5" />
              </button>
              <button
                onClick={() => moveCategory(category.id, 'down')}
                disabled={index === categories.length - 1}
                className="p-1 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <Icons.ChevronDown className="w-5 h-5" />
              </button>
            </div>
            <div
              className="w-12 h-12 rounded-lg flex-shrink-0"
              style={{ backgroundColor: category.color }}
            />
            <div className="flex-1">
              <h3 className="font-semibold text-gray-900">{category.name}</h3>
              <p className="text-sm text-gray-500">Position {index + 1} of {categories.length}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ItemsTab({
  items,
  categories,
  onRefresh,
}: {
  items: Item[];
  categories: Category[];
  onRefresh: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editData, setEditData] = useState({
    base_price: '',
    price_2: '',
    staff_price: '',
  });
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category_id: '',
    base_price: '0.00',
    price_2: '0.00',
    staff_price: '0.00',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const { error } = await supabase.from('items').insert({
        name: formData.name,
        description: formData.description,
        category_id: formData.category_id,
        base_price: parseFloat(formData.base_price),
        price_2: parseFloat(formData.price_2),
        staff_price: parseFloat(formData.staff_price),
        sku: '',
      });

      if (error) {
        console.error('Error creating item:', error);
        alert('Failed to create item: ' + error.message);
        return;
      }

      setFormData({ name: '', description: '', category_id: '', base_price: '0.00', price_2: '0.00', staff_price: '0.00' });
      setShowForm(false);
      onRefresh();
    } catch (error) {
      console.error('Error creating item:', error);
      alert('An error occurred while creating item');
    }
  };

  const toggleCategory = (categoryId: string) => {
    const newCollapsed = new Set(collapsedCategories);
    if (newCollapsed.has(categoryId)) {
      newCollapsed.delete(categoryId);
    } else {
      newCollapsed.add(categoryId);
    }
    setCollapsedCategories(newCollapsed);
  };

  const moveItem = async (itemId: string, direction: 'up' | 'down', categoryId: string) => {
    const categoryItems = items
      .filter(item => item.category_id === categoryId)
      .sort((a, b) => a.sort_order - b.sort_order);

    const currentIndex = categoryItems.findIndex(i => i.id === itemId);

    if (currentIndex === -1) return;
    if (direction === 'up' && currentIndex === 0) return;
    if (direction === 'down' && currentIndex === categoryItems.length - 1) return;

    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    const currentItem = categoryItems[currentIndex];
    const targetItem = categoryItems[targetIndex];

    const updates = [
      supabase.from('items').update({ sort_order: targetItem.sort_order }).eq('id', currentItem.id),
      supabase.from('items').update({ sort_order: currentItem.sort_order }).eq('id', targetItem.id),
    ];

    await Promise.all(updates);
    onRefresh();
  };

  const handleEditItem = (item: Item) => {
    setEditingItem(item.id);
    setEditData({
      base_price: String(item.base_price),
      price_2: String(item.price_2),
      staff_price: String(item.staff_price),
    });
  };

  const handleSaveEdit = async (itemId: string) => {
    const basePrice = parseFloat(editData.base_price);
    const price2 = parseFloat(editData.price_2);
    const staffPrice = parseFloat(editData.staff_price);

    if (isNaN(basePrice) || isNaN(price2) || isNaN(staffPrice)) {
      alert('Please enter valid prices');
      return;
    }

    if (basePrice < 0 || price2 < 0 || staffPrice < 0) {
      alert('Prices cannot be negative');
      return;
    }

    const { error } = await supabase
      .from('items')
      .update({
        base_price: basePrice,
        price_2: price2,
        staff_price: staffPrice,
      })
      .eq('id', itemId);

    if (error) {
      console.error('Error updating item:', error);
      alert('Failed to update item: ' + error.message);
      return;
    }

    setEditingItem(null);
    setEditData({ base_price: '', price_2: '', staff_price: '' });
    onRefresh();
  };

  const handleCancelEdit = () => {
    setEditingItem(null);
    setEditData({ base_price: '', price_2: '', staff_price: '' });
  };

  const filteredItems = items.filter(item => {
    const matchesSearch = searchQuery === '' ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === '' || item.category_id === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const itemsByCategory = categories
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(category => ({
      category,
      items: filteredItems
        .filter(item => item.category_id === category.id)
        .sort((a, b) => a.sort_order - b.sort_order),
    }))
    .filter(group => group.items.length > 0);

  const totalItems = filteredItems.length;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Items</h2>
          <p className="text-sm text-gray-600 mt-1">{totalItems} items total</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium"
        >
          <Icons.Plus className="w-5 h-5" />
          Add Item
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-sm mb-6 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input
              type="text"
              value={formData.description}
              onChange={e => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select
              value={formData.category_id}
              onChange={e => setFormData({ ...formData, category_id: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              required
            >
              <option value="">Select category</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Price 1 (Main)</label>
              <input
                type="number"
                step="0.01"
                value={formData.base_price}
                onChange={e => setFormData({ ...formData, base_price: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Price 2</label>
              <input
                type="number"
                step="0.01"
                value={formData.price_2}
                onChange={e => setFormData({ ...formData, price_2: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Price 3 (Staff)</label>
              <input
                type="number"
                step="0.01"
                value={formData.staff_price}
                onChange={e => setFormData({ ...formData, staff_price: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium">
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg font-medium"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
        <div className="flex gap-4">
          <div className="flex-1">
            <div className="relative">
              <Icons.Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search items by name or description..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
          <div className="w-64">
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Categories</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {itemsByCategory.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm p-12 text-center">
          <Icons.Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-500">No items found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {itemsByCategory.map(({ category, items: categoryItems }) => (
            <div key={category.id} className="bg-white rounded-lg shadow-sm overflow-hidden">
              <button
                onClick={() => toggleCategory(category.id)}
                className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-lg"
                    style={{ backgroundColor: category.color }}
                  />
                  <div className="text-left">
                    <h3 className="text-lg font-semibold text-gray-900">{category.name}</h3>
                    <p className="text-sm text-gray-600">{categoryItems.length} items</p>
                  </div>
                </div>
                {collapsedCategories.has(category.id) ? (
                  <Icons.ChevronRight className="w-5 h-5 text-gray-400" />
                ) : (
                  <Icons.ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>

              {!collapsedCategories.has(category.id) && (
                <div className="border-t">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider w-20">
                          Order
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Item Name
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Description
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Price 1 (Main)
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Price 2
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Price 3 (Staff)
                        </th>
                        <th className="px-6 py-3 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider w-32">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {categoryItems.map((item, index) => (
                        <tr key={item.id} className="hover:bg-gray-50">
                          <td className="px-4 py-4">
                            <div className="flex flex-col items-center gap-1">
                              <button
                                onClick={() => moveItem(item.id, 'up', category.id)}
                                disabled={index === 0}
                                className="p-1 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <Icons.ChevronUp className="w-4 h-4" />
                              </button>
                              <span className="text-xs text-gray-500">{index + 1}</span>
                              <button
                                onClick={() => moveItem(item.id, 'down', category.id)}
                                disabled={index === categoryItems.length - 1}
                                className="p-1 text-gray-600 hover:text-blue-600 hover:bg-blue-50 rounded disabled:opacity-30 disabled:cursor-not-allowed"
                              >
                                <Icons.ChevronDown className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <p className="font-semibold text-gray-900">{item.name}</p>
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-gray-600 text-sm">{item.description || '-'}</p>
                          </td>
                          {editingItem === item.id ? (
                            <>
                              <td className="px-6 py-4 text-right">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={editData.base_price}
                                  onChange={(e) => setEditData({ ...editData, base_price: e.target.value })}
                                  className="w-24 px-2 py-1 border border-blue-500 rounded text-right font-bold"
                                />
                              </td>
                              <td className="px-6 py-4 text-right">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={editData.price_2}
                                  onChange={(e) => setEditData({ ...editData, price_2: e.target.value })}
                                  className="w-24 px-2 py-1 border border-blue-500 rounded text-right font-bold"
                                />
                              </td>
                              <td className="px-6 py-4 text-right">
                                <input
                                  type="number"
                                  step="0.01"
                                  value={editData.staff_price}
                                  onChange={(e) => setEditData({ ...editData, staff_price: e.target.value })}
                                  className="w-24 px-2 py-1 border border-blue-500 rounded text-right font-bold"
                                />
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    onClick={() => handleSaveEdit(item.id)}
                                    className="p-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                                  >
                                    <Icons.Check className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={handleCancelEdit}
                                    className="p-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400"
                                  >
                                    <Icons.X className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-6 py-4 text-right">
                                <span className="font-bold text-gray-900">
                                  ${parseFloat(String(item.base_price)).toFixed(2)}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <span className="font-bold text-gray-900">
                                  ${parseFloat(String(item.price_2)).toFixed(2)}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right">
                                <span className="font-bold text-green-600">
                                  ${parseFloat(String(item.staff_price)).toFixed(2)}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center justify-center">
                                  <button
                                    onClick={() => handleEditItem(item)}
                                    className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                                  >
                                    <Icons.Edit className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ExchangeRatesTab() {
  const [exchangeRates, setExchangeRates] = useState<Array<{
    id: string;
    currency_code: string;
    rate_to_iqd: number;
    symbol: string;
    is_active: boolean;
    payment_method: string;
  }>>([]);
  const [editingRate, setEditingRate] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>('');

  useEffect(() => {
    loadExchangeRates();
  }, []);

  const loadExchangeRates = async () => {
    const { data, error } = await supabase
      .from('exchange_rates')
      .select('*')
      .order('currency_code', { ascending: true })
      .order('payment_method', { ascending: false });

    if (error) {
      console.error('Error loading exchange rates:', error);
      return;
    }

    if (data) {
      setExchangeRates(data.map(rate => ({
        id: rate.id,
        currency_code: rate.currency_code,
        rate_to_iqd: parseFloat(String(rate.rate_to_iqd)),
        symbol: rate.symbol,
        is_active: rate.is_active,
        payment_method: rate.payment_method || 'all',
      })));
    }
  };

  const handleEdit = (rateId: string, currentValue: number) => {
    setEditingRate(rateId);
    setEditValue(String(currentValue));
  };

  const handleSave = async (rateId: string) => {
    const newRate = parseFloat(editValue);
    if (isNaN(newRate) || newRate <= 0) {
      alert('Please enter a valid positive number');
      return;
    }

    const { error } = await supabase
      .from('exchange_rates')
      .update({ rate_to_iqd: newRate })
      .eq('id', rateId);

    if (error) {
      console.error('Error updating exchange rate:', error);
      alert('Failed to update exchange rate');
      return;
    }

    setEditingRate(null);
    setEditValue('');
    loadExchangeRates();
  };

  const handleCancel = () => {
    setEditingRate(null);
    setEditValue('');
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200">
      <div className="p-6 border-b">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Exchange Rates Configuration</h2>
        <p className="text-gray-600">Set exchange rates to Iraqi Dinar (IQD)</p>
      </div>

      <div className="p-6">
        <div className="space-y-4">
          {exchangeRates.map(rate => (
            <div
              key={rate.id}
              className="bg-gray-50 rounded-xl p-5 border-2 border-gray-200 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="bg-blue-600 text-white rounded-lg p-3 font-bold text-xl">
                    {rate.symbol}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">
                      {rate.currency_code}
                      {rate.payment_method !== 'all' && (
                        <span className="ml-2 text-sm font-semibold px-2 py-1 rounded bg-blue-100 text-blue-700">
                          {rate.payment_method === 'card' ? 'Card/Debit' : 'Cash'}
                        </span>
                      )}
                    </h3>
                    {rate.currency_code === 'IQD' ? (
                      <p className="text-sm text-gray-600">Base currency</p>
                    ) : rate.payment_method !== 'all' ? (
                      <p className="text-sm text-gray-600">
                        {rate.payment_method === 'card' ? 'Card & Debit payments' : 'Cash payments'}
                      </p>
                    ) : (
                      <p className="text-sm text-gray-600">Foreign currency</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  {rate.currency_code === 'IQD' ? (
                    <div className="text-right">
                      <div className="text-3xl font-bold text-gray-900">1 IQD</div>
                      <div className="text-sm text-gray-500">Base Rate</div>
                    </div>
                  ) : editingRate === rate.id ? (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="w-32 px-3 py-2 border-2 border-blue-500 rounded-lg text-lg font-bold focus:outline-none focus:ring-2 focus:ring-blue-300"
                          placeholder="Rate"
                          min="0"
                          step="0.01"
                        />
                        <span className="text-gray-600 font-medium">IQD</span>
                      </div>
                      <button
                        onClick={() => handleSave(rate.id)}
                        className="px-4 py-2 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors"
                      >
                        <Icons.Check className="w-5 h-5" />
                      </button>
                      <button
                        onClick={handleCancel}
                        className="px-4 py-2 bg-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-400 transition-colors"
                      >
                        <Icons.X className="w-5 h-5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-3xl font-bold text-gray-900">
                          {rate.rate_to_iqd.toLocaleString()} IQD
                        </div>
                        <div className="text-sm text-gray-500">per 1 {rate.currency_code}</div>
                      </div>
                      <button
                        onClick={() => handleEdit(rate.id, rate.rate_to_iqd)}
                        className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
                      >
                        <Icons.Edit className="w-4 h-4" />
                        Edit
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start gap-3">
            <Icons.Info className="w-5 h-5 text-blue-600 mt-0.5" />
            <div className="text-sm text-blue-900">
              <p className="font-semibold mb-1">How exchange rates work:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>All item prices are stored in IQD (Iraqi Dinar)</li>
                <li>Cashiers can select which currency the customer is paying with</li>
                <li>The system calculates the equivalent and returns change in IQD</li>
                <li>Update these rates regularly to reflect current exchange rates</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AssignmentsTab({
  locations,
  categories,
  items,
  onRefresh,
}: {
  locations: Location[];
  categories: Category[];
  items: Item[];
  onRefresh: () => void;
}) {
  const [selectedLocation, setSelectedLocation] = useState<string>('');
  const [categoryStates, setCategoryStates] = useState<Map<string, { id: string; is_enabled: boolean }>>(new Map());
  const [locationItems, setLocationItems] = useState<LocationItem[]>([]);
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [newVariants, setNewVariants] = useState<Array<{ label: string; price: string }>>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'priced' | 'unpriced'>('all');
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  useEffect(() => {
    if (selectedLocation) {
      loadAssignments();
    }
  }, [selectedLocation]);

  const loadAssignments = async () => {
    const [catRes, itemRes] = await Promise.all([
      supabase
        .from('location_categories')
        .select('id, category_id, is_enabled')
        .eq('location_id', selectedLocation),
      supabase
        .from('location_items')
        .select('*')
        .eq('location_id', selectedLocation)
        .eq('is_available', true)
        .order('variant_order'),
    ]);

    if (catRes.data) {
      const statesMap = new Map();
      catRes.data.forEach(lc => {
        statesMap.set(lc.category_id, { id: lc.id, is_enabled: lc.is_enabled });
      });
      setCategoryStates(statesMap);
    }
    if (itemRes.data) {
      setLocationItems(itemRes.data);
    }
  };

  const toggleCategory = async (categoryId: string) => {
    if (isUpdating) return;
    setIsUpdating(categoryId);

    try {
      const existingState = categoryStates.get(categoryId);

      if (existingState) {
        const { error } = await supabase
          .from('location_categories')
          .update({ is_enabled: !existingState.is_enabled })
          .eq('id', existingState.id);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('location_categories')
          .insert({
            location_id: selectedLocation,
            category_id: categoryId,
            is_enabled: true,
          });

        if (error) throw error;
      }

      await loadAssignments();
    } catch (error: any) {
      console.error('Error toggling category:', error);
      alert('Failed to update category: ' + (error.message || 'Unknown error'));
    } finally {
      setIsUpdating(null);
    }
  };

  const startEditingItem = (itemId: string) => {
    setEditingItem(itemId);
    const itemVariants = locationItems.filter(li => li.item_id === itemId);
    if (itemVariants.length > 0) {
      setNewVariants(
        itemVariants.map(v => ({
          label: v.variant_label,
          price: String(v.price),
        }))
      );
    } else {
      setNewVariants([{ label: '', price: '' }]);
    }
  };

  const addVariantField = () => {
    if (newVariants.length < 3) {
      setNewVariants([...newVariants, { label: '', price: '' }]);
    }
  };

  const removeVariantField = (index: number) => {
    setNewVariants(newVariants.filter((_, i) => i !== index));
  };

  const saveVariants = async (itemId: string) => {
    const validVariants = newVariants.filter(v => v.price && !isNaN(parseFloat(v.price)));

    if (validVariants.length === 0) {
      alert('Please add at least one valid price');
      return;
    }

    await supabase.from('location_items').delete().eq('location_id', selectedLocation).eq('item_id', itemId);

    const variantsToInsert = validVariants.map((v, idx) => ({
      location_id: selectedLocation,
      item_id: itemId,
      price: parseFloat(v.price),
      variant_label: v.label,
      variant_order: idx,
      is_available: true,
    }));

    await supabase.from('location_items').insert(variantsToInsert);

    setEditingItem(null);
    setNewVariants([]);
    loadAssignments();
  };

  const removeAllVariants = async (itemId: string) => {
    await supabase.from('location_items').delete().eq('location_id', selectedLocation).eq('item_id', itemId);
    loadAssignments();
  };

  const enabledCategoryIds = new Set(
    Array.from(categoryStates.entries())
      .filter(([_, state]) => state.is_enabled)
      .map(([categoryId]) => categoryId)
  );
  const availableItems = items.filter(item => enabledCategoryIds.has(item.category_id));

  const getItemVariants = (itemId: string) => {
    return locationItems.filter(li => li.item_id === itemId);
  };

  const filteredAvailableItems = availableItems.filter(item => {
    const matchesSearch = searchQuery === '' ||
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === '' || item.category_id === filterCategory;
    const variants = getItemVariants(item.id);
    const hasPrices = variants.length > 0;
    const matchesStatus = filterStatus === 'all' ||
      (filterStatus === 'priced' && hasPrices) ||
      (filterStatus === 'unpriced' && !hasPrices);
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const itemsByCategory = categories
    .filter(cat => enabledCategoryIds.has(cat.id))
    .map(category => ({
      category,
      items: filteredAvailableItems.filter(item => item.category_id === category.id),
    }))
    .filter(group => group.items.length > 0);

  const stats = {
    totalCategories: enabledCategoryIds.size,
    totalItems: availableItems.length,
    pricedItems: availableItems.filter(item => getItemVariants(item.id).length > 0).length,
  };

  const locationName = locations.find(loc => loc.id === selectedLocation)?.name || '';

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Assignments</h2>
        <p className="text-gray-600">Configure which categories and items are available at each location</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">Select Location</label>
        <select
          value={selectedLocation}
          onChange={e => setSelectedLocation(e.target.value)}
          className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-lg font-medium"
        >
          <option value="">Choose a location to configure...</option>
          {locations.map(loc => (
            <option key={loc.id} value={loc.id}>
              {loc.name}
            </option>
          ))}
        </select>
      </div>

      {selectedLocation && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-blue-600">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Active Categories</p>
                  <p className="text-3xl font-bold text-gray-900">{stats.totalCategories}</p>
                </div>
                <Icons.Layers className="w-10 h-10 text-blue-600" />
              </div>
            </div>
            <div className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-green-600">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Available Items</p>
                  <p className="text-3xl font-bold text-gray-900">{stats.totalItems}</p>
                </div>
                <Icons.Package className="w-10 h-10 text-green-600" />
              </div>
            </div>
            <div className="bg-white p-6 rounded-lg shadow-sm border-l-4 border-orange-600">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Items with Prices</p>
                  <p className="text-3xl font-bold text-gray-900">{stats.pricedItems}</p>
                </div>
                <Icons.DollarSign className="w-10 h-10 text-orange-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Categories Assignment</h3>
            <p className="text-sm text-gray-600 mb-4">Select which categories are available at {locationName}</p>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {categories.map(category => {
                const state = categoryStates.get(category.id);
                const isEnabled = state?.is_enabled || false;
                const isThisUpdating = isUpdating === category.id;
                return (
                  <button
                    key={category.id}
                    onClick={() => toggleCategory(category.id)}
                    disabled={isThisUpdating}
                    className={`p-4 rounded-lg border-2 transition-all ${
                      isEnabled
                        ? 'border-blue-600 bg-blue-50 shadow-md'
                        : 'border-gray-200 bg-white hover:border-gray-300 hover:shadow'
                    } ${isThisUpdating ? 'opacity-50 cursor-wait' : ''}`}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                        style={{ backgroundColor: category.color }}
                      >
                        <Icons.Package className="w-4 h-4" />
                      </div>
                      {isEnabled && <Icons.Check className="w-5 h-5 text-blue-600 ml-auto" />}
                    </div>
                    <h4 className="font-semibold text-gray-900">{category.name}</h4>
                    <p className="text-xs text-gray-600 mt-1">
                      {isThisUpdating ? 'Updating...' : isEnabled ? 'Active - Click to disable' : 'Click to enable'}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {availableItems.length > 0 && (
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-xl font-semibold text-gray-900">Items & Price Variants</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    Add up to 3 price variants per item (e.g., Small, Medium, Large)
                  </p>
                </div>
              </div>

              <div className="flex gap-4 mb-6">
                <div className="flex-1">
                  <div className="relative">
                    <Icons.Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Search items..."
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                  </div>
                </div>
                <select
                  value={filterCategory}
                  onChange={e => setFilterCategory(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">All Categories</option>
                  {categories.filter(cat => enabledCategoryIds.has(cat.id)).map(cat => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value as 'all' | 'priced' | 'unpriced')}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="all">All Items</option>
                  <option value="priced">With Prices</option>
                  <option value="unpriced">Without Prices</option>
                </select>
              </div>

              {filteredAvailableItems.length === 0 ? (
                <div className="text-center py-12">
                  <Icons.Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">No items found matching your filters</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {itemsByCategory.map(({ category, items: categoryItems }) => (
                    <div key={category.id}>
                      <div className="flex items-center gap-3 mb-3">
                        <div
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white"
                          style={{ backgroundColor: category.color }}
                        >
                          <Icons.Package className="w-4 h-4" />
                        </div>
                        <h4 className="text-lg font-semibold text-gray-900">{category.name}</h4>
                        <span className="text-sm text-gray-500">({categoryItems.length} items)</span>
                      </div>
                      <div className="space-y-3">
                        {categoryItems.map(item => {
                          const variants = getItemVariants(item.id);
                          const isEditing = editingItem === item.id;

                          return (
                            <div key={item.id} className="bg-gray-50 p-5 rounded-lg border border-gray-200">
                              <div className="flex items-start justify-between mb-3">
                                <div>
                                  <h5 className="text-lg font-semibold text-gray-900">{item.name}</h5>
                                  {item.description && (
                                    <p className="text-sm text-gray-600">{item.description}</p>
                                  )}
                                  <p className="text-sm text-gray-500 mt-1">
                                    Base Price: ${parseFloat(String(item.base_price)).toFixed(2)}
                                  </p>
                                </div>
                                <div className="flex gap-2">
                                  {!isEditing && (
                                    <>
                                      <button
                                        onClick={() => startEditingItem(item.id)}
                                        className="flex items-center gap-1 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                                      >
                                        <Icons.Edit className="w-4 h-4" />
                                        {variants.length > 0 ? 'Edit' : 'Add Prices'}
                                      </button>
                                      {variants.length > 0 && (
                                        <button
                                          onClick={() => removeAllVariants(item.id)}
                                          className="flex items-center gap-1 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
                                        >
                                          <Icons.Trash2 className="w-4 h-4" />
                                          Remove
                                        </button>
                                      )}
                                    </>
                                  )}
                                </div>
                              </div>

                              {!isEditing && variants.length > 0 && (
                                <div className="grid grid-cols-3 gap-3">
                                  {variants.map(v => (
                                    <div key={v.id} className="bg-white p-4 rounded-lg border border-gray-200">
                                      <p className="text-xs text-gray-600 mb-1">{v.variant_label || 'Standard'}</p>
                                      <p className="text-xl font-bold text-gray-900">
                                        ${parseFloat(String(v.price)).toFixed(2)}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {isEditing && (
                                <div className="space-y-3 border-t border-gray-300 pt-4 mt-3">
                                  {newVariants.map((variant, idx) => (
                                    <div key={idx} className="flex gap-3 items-end">
                                      <div className="flex-1">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">
                                          Variant Label {idx + 1}
                                        </label>
                                        <input
                                          type="text"
                                          value={variant.label}
                                          onChange={e => {
                                            const updated = [...newVariants];
                                            updated[idx].label = e.target.value;
                                            setNewVariants(updated);
                                          }}
                                          placeholder="e.g., Small, Medium, Large"
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        />
                                      </div>
                                      <div className="w-32">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Price</label>
                                        <input
                                          type="number"
                                          step="0.01"
                                          value={variant.price}
                                          onChange={e => {
                                            const updated = [...newVariants];
                                            updated[idx].price = e.target.value;
                                            setNewVariants(updated);
                                          }}
                                          placeholder="0.00"
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                        />
                                      </div>
                                      {newVariants.length > 1 && (
                                        <button
                                          onClick={() => removeVariantField(idx)}
                                          className="px-3 py-2 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg"
                                        >
                                          <Icons.X className="w-5 h-5" />
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                  <div className="flex gap-2 pt-2">
                                    {newVariants.length < 3 && (
                                      <button
                                        onClick={addVariantField}
                                        className="flex items-center gap-1 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-medium"
                                      >
                                        <Icons.Plus className="w-4 h-4" />
                                        Add Variant
                                      </button>
                                    )}
                                    <button
                                      onClick={() => saveVariants(item.id)}
                                      className="flex items-center gap-1 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium"
                                    >
                                      <Icons.Check className="w-4 h-4" />
                                      Save
                                    </button>
                                    <button
                                      onClick={() => {
                                        setEditingItem(null);
                                        setNewVariants([]);
                                      }}
                                      className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg text-sm font-medium"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface ProductAnalytics {
  item_id: string;
  item_name: string;
  category_id: string;
  total_quantity: number;
  total_revenue: number;
  transaction_count: number;
  avg_unit_price: number;
}

function AnalyticsTab({
  locations,
  categories,
  items,
}: {
  locations: Location[];
  categories: Category[];
  items: Item[];
}) {
  const [selectedLocation, setSelectedLocation] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [startHour, setStartHour] = useState<string>('');
  const [endHour, setEndHour] = useState<string>('');
  const [analytics, setAnalytics] = useState<ProductAnalytics[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sortBy, setSortBy] = useState<'revenue' | 'quantity'>('quantity');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const loadAnalytics = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_product_sales_analytics', {
        p_location_id: selectedLocation || null,
        p_start_date: startDate ? new Date(startDate).toISOString() : null,
        p_end_date: endDate ? new Date(endDate + 'T23:59:59').toISOString() : null,
        p_item_id: selectedItem || null,
        p_category_id: selectedCategory || null,
        p_start_hour: startHour ? parseInt(startHour) : null,
        p_end_hour: endHour ? parseInt(endHour) : null,
      });

      if (error) {
        console.error('Error loading analytics:', error);
        alert('Failed to load analytics: ' + error.message);
        return;
      }

      setAnalytics(data || []);
    } catch (error) {
      console.error('Error loading analytics:', error);
      alert('An error occurred while loading analytics');
    } finally {
      setIsLoading(false);
    }
  };

  const totalRevenue = analytics.reduce((sum, item) => sum + parseFloat(String(item.total_revenue)), 0);
  const totalQuantity = analytics.reduce((sum, item) => sum + item.total_quantity, 0);

  const getCategoryName = (categoryId: string) => {
    return categories.find(c => c.id === categoryId)?.name || 'Unknown';
  };

  const filteredItems = selectedCategory
    ? items.filter(item => item.category_id === selectedCategory)
    : items;

  const handleSort = (column: 'revenue' | 'quantity') => {
    if (sortBy === column) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(column);
      setSortOrder('desc');
    }
  };

  const sortedAnalytics = useMemo(() => {
    if (analytics.length === 0) return [];

    return [...analytics].sort((a, b) => {
      let aValue: number, bValue: number;

      if (sortBy === 'revenue') {
        aValue = typeof a.total_revenue === 'number' ? a.total_revenue : parseFloat(String(a.total_revenue)) || 0;
        bValue = typeof b.total_revenue === 'number' ? b.total_revenue : parseFloat(String(b.total_revenue)) || 0;
      } else {
        aValue = typeof a.total_quantity === 'number' ? a.total_quantity : Number(a.total_quantity) || 0;
        bValue = typeof b.total_quantity === 'number' ? b.total_quantity : Number(b.total_quantity) || 0;
      }

      if (aValue === bValue) return 0;

      return sortOrder === 'desc' ? bValue - aValue : aValue - bValue;
    });
  }, [analytics, sortBy, sortOrder]);

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-2">Sales Analytics</h2>
        <p className="text-gray-600">Analyze sales performance by product, category, date range, and time of day</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Filters</h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
            <select
              value={selectedLocation}
              onChange={e => setSelectedLocation(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Locations</option>
              {locations.map(location => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select
              value={selectedCategory}
              onChange={e => {
                setSelectedCategory(e.target.value);
                setSelectedItem('');
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Categories</option>
              {categories.map(category => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Product</label>
            <select
              value={selectedItem}
              onChange={e => setSelectedItem(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Products</option>
              {filteredItems.map(item => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Start Hour</label>
            <select
              value={startHour}
              onChange={e => setStartHour(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Hours</option>
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i.toString()}>
                  {i.toString().padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">End Hour</label>
            <select
              value={endHour}
              onChange={e => setEndHour(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Hours</option>
              {Array.from({ length: 24 }, (_, i) => (
                <option key={i} value={i.toString()}>
                  {i.toString().padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={loadAnalytics}
          disabled={isLoading}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? 'Loading...' : 'Apply Filters'}
        </button>
      </div>

      {analytics.length > 0 && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center gap-3">
                <div className="bg-green-100 p-3 rounded-lg">
                  <Icons.DollarSign className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Revenue</p>
                  <p className="text-2xl font-bold text-gray-900">${totalRevenue.toFixed(2)}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center gap-3">
                <div className="bg-blue-100 p-3 rounded-lg">
                  <Icons.Package className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Items Sold</p>
                  <p className="text-2xl font-bold text-gray-900">{totalQuantity.toLocaleString()}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-sm p-6">
              <div className="flex items-center gap-3">
                <div className="bg-orange-100 p-3 rounded-lg">
                  <Icons.TrendingUp className="w-6 h-6 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm text-gray-600">Products</p>
                  <p className="text-2xl font-bold text-gray-900">{analytics.length}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm p-6 mb-6 border-2 border-gray-200">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Icons.ArrowUpDown className="w-5 h-5 text-gray-500" />
                  <span className="text-base font-semibold text-gray-900">Sort Results</span>
                </div>
                <p className="text-sm text-gray-500">Click a button to sort. Click again to reverse order.</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => handleSort('quantity')}
                  className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all transform hover:scale-105 ${
                    sortBy === 'quantity'
                      ? 'bg-blue-600 text-white shadow-lg ring-2 ring-blue-300'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 shadow-sm'
                  }`}
                >
                  <Icons.Package className="w-5 h-5" />
                  <span>Quantity</span>
                  {sortBy === 'quantity' && (
                    sortOrder === 'desc' ?
                      <Icons.ArrowDown className="w-4 h-4 animate-pulse" /> :
                      <Icons.ArrowUp className="w-4 h-4 animate-pulse" />
                  )}
                </button>
                <button
                  onClick={() => handleSort('revenue')}
                  className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all transform hover:scale-105 ${
                    sortBy === 'revenue'
                      ? 'bg-green-600 text-white shadow-lg ring-2 ring-green-300'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 shadow-sm'
                  }`}
                >
                  <Icons.DollarSign className="w-5 h-5" />
                  <span>Revenue</span>
                  {sortBy === 'revenue' && (
                    sortOrder === 'desc' ?
                      <Icons.ArrowDown className="w-4 h-4 animate-pulse" /> :
                      <Icons.ArrowUp className="w-4 h-4 animate-pulse" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        {analytics.length === 0 ? (
          <div className="p-12 text-center">
            <Icons.BarChart3 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 mb-2">No analytics data available</p>
            <p className="text-sm text-gray-400">Apply filters and click "Apply Filters" to view analytics</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Rank
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Category
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Quantity Sold
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Total Revenue
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Avg Price
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Transactions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sortedAnalytics.map((item, index) => {
                  const getRankBadge = () => {
                    if (index === 0) {
                      return (
                        <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-yellow-100 text-yellow-700 font-bold text-base border-2 border-yellow-400">
                          #{index + 1}
                        </span>
                      );
                    } else if (index === 1) {
                      return (
                        <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-gray-200 text-gray-700 font-bold text-base border-2 border-gray-400">
                          #{index + 1}
                        </span>
                      );
                    } else if (index === 2) {
                      return (
                        <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-orange-100 text-orange-700 font-bold text-base border-2 border-orange-400">
                          #{index + 1}
                        </span>
                      );
                    } else {
                      return <span className="text-gray-600 font-semibold">#{index + 1}</span>;
                    }
                  };

                  return (
                    <tr key={`${item.item_id}-${item.item_name}`} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        {getRankBadge()}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-gray-900">{item.item_name}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-gray-600">{getCategoryName(item.category_id)}</p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-gray-900 font-medium">{item.total_quantity.toLocaleString()}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="font-bold text-green-600 text-base">
                          ${parseFloat(String(item.total_revenue)).toFixed(2)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-gray-600">
                          ${parseFloat(String(item.avg_unit_price)).toFixed(2)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-gray-600">{item.transaction_count}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
