import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { offlineStorage } from '../lib/offlineStorage';
import { syncService } from '../lib/syncService';
import { ReceiptPrinter } from '../lib/receiptPrinter';
import { Location, Category, Item, CartItem, LocationItem } from '../types';
import * as Icons from 'lucide-react';

interface ItemWithVariants extends Item {
  variants: Array<{
    location_item_id: string;
    price: number;
    price_2: number;
    staff_price: number;
    variant_label: string;
    variant_order: number;
  }>;
}

export default function POSView() {
  const [selectedLocation, setSelectedLocation] = useState<Location | null>(null);
  const [locations, setLocations] = useState<Location[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [allItems, setAllItems] = useState<ItemWithVariants[]>([]);
  const [displayedItems, setDisplayedItems] = useState<ItemWithVariants[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [pendingSalesCount, setPendingSalesCount] = useState(0);
  const [selectedItemForModal, setSelectedItemForModal] = useState<ItemWithVariants | null>(null);
  const [userInfo, setUserInfo] = useState<{ username: string; location: string; shift: string } | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [reportData, setReportData] = useState<Array<{ payment_method: string; receipt_count: number; total_amount: number }>>([]);
  const [notification, setNotification] = useState<{ message: string; receiptNumber: string; total: number } | null>(null);
  const [exchangeRates, setExchangeRates] = useState<Array<{ currency_code: string; rate_to_iqd: number; symbol: string; denominations: number[]; payment_method: string }>>([]);
  const [selectedCurrency, setSelectedCurrency] = useState('IQD');
  const [showDenominationModal, setShowDenominationModal] = useState(false);
  const [selectedDenominations, setSelectedDenominations] = useState<number[]>([]);
  const [changeInfo, setChangeInfo] = useState<{ totalPaid: number; change: number; currency: string } | null>(null);
  const [showCardPaymentModal, setShowCardPaymentModal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const [isStaffMode, setIsStaffMode] = useState<boolean>(false);
  const [selectedDiscount, setSelectedDiscount] = useState<number | null>(null);
  const [discounts, setDiscounts] = useState<Array<{ id: number; percentage: number }>>([]);

  useEffect(() => {
    const subtotal = cart.reduce((sum, ci) => sum + ci.price * ci.quantity, 0);
    const discount = selectedDiscount ? discounts.find(d => d.id === selectedDiscount) : null;
    const discountAmount = discount ? (subtotal * discount.percentage) / 100 : 0;
    const totalBeforeRounding = subtotal - discountAmount;
    const total = totalBeforeRounding > 0 ? Math.ceil(totalBeforeRounding / 250) * 250 : 0;

    const message = {
      items: cart.map(ci => ({
        id: ci.id,
        name: ci.name,
        quantity: ci.quantity,
        price: ci.price,
        total: ci.price * ci.quantity,
      })),
      subtotal,
      discountPercent: discount?.percentage || 0,
      discountAmount,
      total,
      paymentCompleted: false,
      timestamp: Date.now(),
    };

    try {
      localStorage.setItem('pos-customer-display', JSON.stringify(message));
      window.dispatchEvent(new Event('pos-update'));
      console.log('Sent to customer display:', message);
    } catch (error) {
      console.error('Could not update customer display:', error);
    }
  }, [cart, selectedDiscount, discounts]);

  useEffect(() => {
    const initializeComponent = async () => {
      await loadUserAndLocation();
      await loadExchangeRates();

      setTimeout(() => {
        syncService.init();
        syncService.setOnSyncCallback(() => {
          updatePendingSalesCount();
        });

        syncService.setOnConnectionChangeCallback((online) => {
          console.log('Connection status update received:', online);
          setIsOnline(online);
          updatePendingSalesCount();
        });

        setIsOnline(syncService.getOnlineStatus());
        updatePendingSalesCount();
      }, 1000);
    };

    initializeComponent();

    const countInterval = setInterval(updatePendingSalesCount, 5000);

    return () => {
      clearInterval(countInterval);
      syncService.stopPeriodicSync();
    };
  }, []);

  const updatePendingSalesCount = async () => {
    const count = await syncService.getPendingSalesCount();
    setPendingSalesCount(count);
  };

  const handleManualSync = async () => {
    if (isSyncing || pendingSalesCount === 0) return;

    setIsSyncing(true);
    try {
      const result = await syncService.manualSync();
      if (result.synced > 0 && result.failed === 0) {
        alert(`✓ Successfully synced all ${result.synced} sale(s)!`);
      } else if (result.synced > 0 && result.failed > 0) {
        alert(`Partially synced:\n✓ ${result.synced} successful\n✗ ${result.failed} failed\n\nFailed sales will retry automatically.`);
      } else if (result.failed > 0) {
        alert(`Failed to sync ${result.failed} sale(s).\n\nWill retry automatically. Check console for details.`);
      }
      updatePendingSalesCount();
    } catch (error: any) {
      console.error('Manual sync failed:', error);
      alert(`Cannot sync: ${error.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRetryConnection = async () => {
    if (isCheckingConnection) return;

    setIsCheckingConnection(true);
    console.log('Manual connection test triggered');

    try {
      const isConnected = await syncService.forceConnectivityCheck();
      if (isConnected) {
        console.log('✓ Connection restored successfully!');
        if (pendingSalesCount > 0) {
          console.log(`Starting automatic sync of ${pendingSalesCount} pending sales...`);
          await syncService.syncPendingSales();
        }
      } else {
        const status = syncService.getConnectionStatus();
        console.log(`✗ Still offline (${status.consecutiveFailures} failures, ${Math.floor(status.timeSinceLastSuccess / 1000)}s since last success)`);
      }
    } catch (error: any) {
      console.error('Connection retry failed:', error);
    } finally {
      setIsCheckingConnection(false);
    }
  };

  const loadExchangeRates = async () => {
    try {
      const { data, error } = await supabase
        .from('exchange_rates')
        .select('*')
        .eq('is_active', true)
        .order('currency_code');

      if (error) throw error;
      if (data) {
        setExchangeRates(data.map(rate => ({
          currency_code: rate.currency_code,
          rate_to_iqd: parseFloat(String(rate.rate_to_iqd)),
          symbol: rate.symbol,
          denominations: rate.denominations as number[],
          payment_method: rate.payment_method || 'all',
        })));
      }
    } catch (error) {
      console.error('Error loading exchange rates:', error);
    }
  };

  useEffect(() => {
    if (selectedLocation) {
      loadLocationData();
      loadDiscounts();
    }
  }, [selectedLocation]);

  const loadDiscounts = () => {
    if (!selectedLocation) return;

    const availableDiscounts: Array<{ id: number; percentage: number }> = [];

    if (selectedLocation.discount_1_enabled) {
      availableDiscounts.push({
        id: 1,
        percentage: Number(selectedLocation.discount_1_percentage || 15),
      });
    }

    if (selectedLocation.discount_2_enabled) {
      availableDiscounts.push({
        id: 2,
        percentage: Number(selectedLocation.discount_2_percentage || 50),
      });
    }

    setDiscounts(availableDiscounts);
  };

  useEffect(() => {
    if (selectedCategory) {
      const filtered = allItems
        .filter(item => item.category_id === selectedCategory.id)
        .sort((a, b) => a.sort_order - b.sort_order);
      setDisplayedItems(filtered);
    }
  }, [selectedCategory, allItems]);

  const loadUserAndLocation = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        console.error('No user found');
        return;
      }

      const user = session.user;

      const { data: profile } = await supabase
        .from('user_profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();

      if (!profile) {
        console.error('No profile found');
        return;
      }

      const username = profile.username;
      const locationMatch = username.match(/^(K\d+)/);
      const shiftMatch = username.match(/([ABC])$/);

      if (!locationMatch || !shiftMatch) {
        console.error('Username does not match expected format (e.g., K1A, K2B). Username:', username);
        alert(`Invalid username format: ${username}\n\nUsername must be in format: K1A, K1B, K1C, K2A, etc.\n\nPlease contact admin to update your username.`);
        return;
      }

      const locationCode = locationMatch[1];
      const shift = shiftMatch[1];

      setUserInfo({ username, location: locationCode, shift });

      const { data: locationData } = await supabase
        .from('locations')
        .select('*')
        .eq('name', locationCode)
        .eq('is_active', true)
        .maybeSingle();

      if (locationData) {
        setSelectedLocation(locationData);
      } else {
        console.error('No location found for code:', locationCode);
        alert(`Location ${locationCode} not found. Please contact admin.`);
      }
    } catch (error) {
      console.error('Error loading user location:', error);
      alert('Error loading location. Please refresh and try again.');
    }
  };

  const loadLocationData = async () => {
    if (!selectedLocation) return;

    setIsLoading(true);

    const [categoriesRes, itemsRes] = await Promise.all([
      supabase
        .from('location_categories')
        .select('category_id, categories(*)')
        .eq('location_id', selectedLocation.id)
        .eq('is_enabled', true)
        .order('sort_order'),
      supabase
        .from('location_items')
        .select('id, price, price_2, staff_price, variant_label, variant_order, item_id, items(*)')
        .eq('location_id', selectedLocation.id)
        .eq('is_available', true)
        .order('variant_order'),
    ]);

    if (categoriesRes.data) {
      const cats = categoriesRes.data
        .map((lc: any) => lc.categories)
        .filter(Boolean)
        .sort((a: any, b: any) => a.sort_order - b.sort_order);
      setCategories(cats);
    }

    if (itemsRes.data) {
      const itemsMap = new Map<string, ItemWithVariants>();

      itemsRes.data.forEach((li: any) => {
        if (!li.items) return;

        const itemId = li.items.id;
        if (!itemsMap.has(itemId)) {
          itemsMap.set(itemId, {
            ...li.items,
            variants: [],
          });
        }

        const item = itemsMap.get(itemId)!;
        itemsMap.get(itemId)!.variants.push({
          location_item_id: li.id,
          price: parseFloat(li.price),
          price_2: li.price_2 !== null ? parseFloat(li.price_2) : parseFloat(item.price_2),
          staff_price: li.staff_price !== null ? parseFloat(li.staff_price) : parseFloat(item.staff_price),
          variant_label: li.variant_label || '',
          variant_order: li.variant_order || 0,
        });
      });

      setAllItems(Array.from(itemsMap.values()));
    }

    setIsLoading(false);
  };

  const handleItemClick = (item: ItemWithVariants) => {
    if (item.variants.length === 1) {
      addToCart(item, 0);
    } else {
      setSelectedItemForModal(item);
    }
  };

  const addToCart = (item: ItemWithVariants, variantIndex: number = 0) => {
    const variant = item.variants[variantIndex];
    if (!variant || !selectedLocation) return;

    const priceTier = isStaffMode ? 3 : (selectedLocation.default_price_tier || 1);

    let selectedPrice: number;
    switch (priceTier) {
      case 2:
        selectedPrice = variant.price_2;
        break;
      case 3:
        selectedPrice = variant.staff_price;
        break;
      default:
        selectedPrice = variant.price;
    }

    setCart(prevCart => {
      const existingItem = prevCart.find(
        ci => ci.item.id === item.id && ci.location_item_id === variant.location_item_id && ci.price_tier === priceTier
      );

      if (existingItem) {
        return prevCart.map(ci =>
          ci.item.id === item.id && ci.location_item_id === variant.location_item_id && ci.price_tier === priceTier
            ? { ...ci, quantity: ci.quantity + 1 }
            : ci
        );
      }

      return [
        ...prevCart,
        {
          item,
          quantity: 1,
          price: selectedPrice,
          price_tier: priceTier,
          variant_label: variant.variant_label,
          location_item_id: variant.location_item_id,
        },
      ];
    });

    setSelectedItemForModal(null);
  };

  const updateQuantity = (locationItemId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart(prevCart => prevCart.filter(ci => ci.location_item_id !== locationItemId));
    } else {
      setCart(prevCart =>
        prevCart.map(ci => (ci.location_item_id === locationItemId ? { ...ci, quantity } : ci))
      );
    }
  };

  const clearCart = () => {
    setCart([]);
    setSelectedCurrency('IQD');
    setSelectedDiscount(null);
    setIsStaffMode(false);
  };

  const openCustomerDisplay = () => {
    const baseUrl = window.location.origin + window.location.pathname;
    const customerDisplayUrl = `${baseUrl}?customer-display=true`;
    window.open(customerDisplayUrl, 'CustomerDisplay', 'width=1024,height=768,menubar=no,toolbar=no,location=no,status=no');
  };

  const calculateTotal = () => {
    const subtotal = cart.reduce((sum, ci) => sum + ci.price * ci.quantity, 0);
    const discount = selectedDiscount ? discounts.find(d => d.id === selectedDiscount) : null;
    const discountAmount = discount ? (subtotal * discount.percentage) / 100 : 0;
    const totalBeforeRounding = subtotal - discountAmount;
    const total = Math.ceil(totalBeforeRounding / 250) * 250;
    return { subtotal, discountAmount, total, totalBeforeRounding };
  };

  const handleCashPayment = () => {
    if (cart.length === 0) return;
    setShowDenominationModal(true);
    setSelectedDenominations([]);
    setChangeInfo(null);
  };

  const handleDenominationAdd = (denomination: number) => {
    const newDenominations = [...selectedDenominations, denomination];
    setSelectedDenominations(newDenominations);
    calculateChange(newDenominations);
  };

  const handleDenominationRemove = (index: number) => {
    const newDenominations = selectedDenominations.filter((_, i) => i !== index);
    setSelectedDenominations(newDenominations);
    if (newDenominations.length > 0) {
      calculateChange(newDenominations);
    } else {
      setChangeInfo(null);
    }
  };

  const getExchangeRate = (currencyCode: string, paymentType: 'cash' | 'card') => {
    const specificRate = exchangeRates.find(
      r => r.currency_code === currencyCode && r.payment_method === paymentType
    );
    if (specificRate) return specificRate;

    const allRate = exchangeRates.find(
      r => r.currency_code === currencyCode && r.payment_method === 'all'
    );
    return allRate;
  };

  const calculateChange = (denominations: number[]) => {
    const { total } = calculateTotal();
    const currency = getExchangeRate(selectedCurrency, 'cash');
    if (!currency) return;

    const totalPaid = denominations.reduce((sum, denom) => sum + denom, 0);
    const totalPaidInIQD = totalPaid * currency.rate_to_iqd;
    const change = totalPaidInIQD - total;

    setChangeInfo({
      totalPaid: totalPaid,
      change: change,
      currency: selectedCurrency,
    });
  };

  const confirmCashPayment = async () => {
    if (!changeInfo || selectedDenominations.length === 0) return;
    setShowDenominationModal(false);
    await processSale('cash');
    setChangeInfo(null);
    setSelectedDenominations([]);
  };

  const calculateCardPaymentUSD = () => {
    const { total } = calculateTotal();
    const usdCardRate = getExchangeRate('USD', 'card');
    const rateValue = usdCardRate?.rate_to_iqd || 1320;
    const usdAmount = total / rateValue;
    return {
      iqd: total,
      usd: usdAmount,
      rate: rateValue
    };
  };

  const handleCardPayment = () => {
    if (cart.length === 0) return;
    setShowCardPaymentModal(true);
  };

  const confirmCardPayment = async () => {
    setShowCardPaymentModal(false);
    await processSale('card');
  };

  const processSale = async (paymentMethod: string) => {
    if (cart.length === 0 || !selectedLocation || isProcessing) return;

    setIsProcessing(true);

    try {
      const { total } = calculateTotal();
      const priceTier = isStaffMode ? 3 : (selectedLocation.default_price_tier || 1);
      let saleProcessedOnline = false;

      if (isOnline) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session?.user) throw new Error('User not authenticated');

          const user = session.user;

          const { data: profile, error: profileError } = await supabase
            .from('user_profiles')
            .select('username')
            .eq('id', user.id)
            .maybeSingle();

          if (profileError) throw profileError;
          if (!profile) throw new Error('User profile not found');

          const username = profile.username;
          const location = username.match(/^(K\d+)/)?.[1] || 'K1';
          const shift = username.match(/([ABC])$/)?.[1] || 'A';

          const saleNumber = `ONLINE-${Date.now()}`;
          const saleDate = new Date().toISOString();

          const saleItems = cart.map(ci => {
            const category = categories.find(c => c.id === ci.item.category_id);
            return {
              item_id: ci.item.id,
              item_name: ci.item.name + (ci.variant_label ? ` (${ci.variant_label})` : ''),
              quantity: ci.quantity,
              unit_price: ci.price,
              subtotal: ci.price * ci.quantity,
              category_id: ci.item.category_id,
              category_name: category?.name || '',
              variant_label: ci.variant_label || '',
            };
          });

          const { data: receiptNumber, error: syncError } = await supabase.rpc('sync_pending_sale', {
            p_cashier_id: user.id,
            p_cashier_username: username,
            p_shift: shift,
            p_location: location,
            p_payment_method: paymentMethod,
            p_sale_date: saleDate,
            p_location_id: selectedLocation.id,
            p_sale_number: saleNumber,
            p_subtotal: total,
            p_tax: 0,
            p_total: total,
            p_sale_items: saleItems,
            p_price_tier: priceTier,
          });

          if (syncError || !receiptNumber) {
            throw syncError || new Error('Failed to process sale');
          }

          const receiptData = {
            receiptNumber: receiptNumber,
            cashierUsername: username,
            location,
            shift,
            items: cart.map(ci => ({
              name: ci.item.name + (ci.variant_label ? ` (${ci.variant_label})` : ''),
              quantity: ci.quantity,
              price: ci.price,
              total: ci.price * ci.quantity,
            })),
            subtotal: total,
            total: total,
            paymentMethod: paymentMethod,
            priceTier: priceTier,
            amountPaid: changeInfo?.totalPaid,
            change: changeInfo?.change,
            currency: changeInfo?.currency,
            date: new Date(),
          };

          ReceiptPrinter.autoPrintReceipt(receiptData, paymentMethod === 'cash');

          setNotification({
            message: 'Sale completed successfully!',
            receiptNumber: receiptNumber,
            total: total,
          });

          setTimeout(() => setNotification(null), 4000);
          saleProcessedOnline = true;
        } catch (onlineError) {
          console.error('Online sale processing failed, switching to offline mode:', onlineError);
          setIsOnline(false);
        }
      }

      if (!saleProcessedOnline) {
        const saleNumber = `OFFLINE-${Date.now()}`;
        const sale = {
          location_id: selectedLocation.id,
          sale_number: saleNumber,
          subtotal: total,
          tax: 0,
          total: total,
          payment_method: paymentMethod,
          price_tier: priceTier,
          status: 'completed',
          synced: false,
          sale_date: new Date().toISOString(),
        };

        const saleItems = cart.map(ci => {
          const category = categories.find(c => c.id === ci.item.category_id);
          return {
            item_id: ci.item.id,
            item_name: ci.item.name + (ci.variant_label ? ` (${ci.variant_label})` : ''),
            quantity: ci.quantity,
            unit_price: ci.price,
            subtotal: ci.price * ci.quantity,
            category_id: ci.item.category_id,
            category_name: category?.name || '',
            variant_label: ci.variant_label || '',
          };
        });

        const { data: { session } } = await supabase.auth.getSession();
        const metadata = session?.user ? {
          cashier_id: session.user.id,
          cashier_username: userInfo?.username || 'Unknown',
          shift: userInfo?.shift || 'A',
          location: userInfo?.location || 'K1',
        } : undefined;

        await offlineStorage.savePendingSale(sale, saleItems, metadata);

        const receiptData = {
          receiptNumber: saleNumber,
          cashierUsername: userInfo?.username || 'Cashier',
          location: userInfo?.location || 'K1',
          shift: userInfo?.shift || 'A',
          items: cart.map(ci => ({
            name: ci.item.name + (ci.variant_label ? ` (${ci.variant_label})` : ''),
            quantity: ci.quantity,
            price: ci.price,
            total: ci.price * ci.quantity,
          })),
          subtotal: total,
          total: total,
          paymentMethod: paymentMethod,
          priceTier: priceTier,
          amountPaid: changeInfo?.totalPaid,
          change: changeInfo?.change,
          currency: changeInfo?.currency,
          date: new Date(),
        };

        ReceiptPrinter.autoPrintReceipt(receiptData, paymentMethod === 'cash');

        setNotification({
          message: 'Sale saved offline - will sync when online',
          receiptNumber: saleNumber,
          total: total,
        });

        setTimeout(() => setNotification(null), 5000);
      }

      try {
        const message = {
          items: [],
          subtotal: 0,
          discountPercent: 0,
          discountAmount: 0,
          total: 0,
          paymentCompleted: true,
          timestamp: Date.now(),
        };
        localStorage.setItem('pos-customer-display', JSON.stringify(message));
        window.dispatchEvent(new Event('pos-update'));
      } catch (error) {
        console.warn('Could not notify customer display of payment completion:', error);
      }

      clearCart();
      updatePendingSalesCount();
    } catch (error) {
      console.error('Error processing sale:', error);
      alert('Error processing sale. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const { total } = calculateTotal();


  const loadDailyReport = async () => {
    if (!userInfo) return;

    try {
      const { data, error } = await supabase.rpc('get_daily_cashier_report', {
        p_cashier_username: userInfo.username,
        p_location: userInfo.location,
        p_shift: userInfo.shift,
        p_date: new Date().toISOString().split('T')[0],
      });

      if (error) throw error;
      setReportData(data || []);
      setShowReport(true);
    } catch (error) {
      console.error('Error loading report:', error);
      alert('Failed to load report. Please try again.');
    }
  };

  if (!selectedLocation) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-400 text-lg">Loading...</div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-gray-50 flex flex-col overflow-hidden">
      <div className="bg-white border-b shadow-sm">
        <div className="px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{selectedLocation.name}</h1>
              <p className="text-sm text-gray-500">
                {userInfo && `${userInfo.username} • Shift ${userInfo.shift}`}
              </p>
            </div>

            {discounts.length > 0 && (
              <div className="flex items-center gap-4 pl-6 border-l border-gray-300">
                <span className="text-base font-semibold text-gray-700">Discount:</span>
                <button
                  onClick={() => setSelectedDiscount(null)}
                  className={`px-8 py-4 text-lg font-bold rounded-xl transition-all shadow-md min-w-[120px] ${
                    selectedDiscount === null
                      ? 'bg-gray-600 text-white ring-4 ring-gray-400'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  None
                </button>
                {discounts.map(discount => (
                  <button
                    key={discount.id}
                    onClick={() => setSelectedDiscount(discount.id)}
                    className={`px-8 py-4 text-lg font-bold rounded-xl transition-all shadow-md min-w-[120px] ${
                      selectedDiscount === discount.id
                        ? 'bg-green-600 text-white ring-4 ring-green-400'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    {discount.percentage}%
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={openCustomerDisplay}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors font-medium"
            >
              <Icons.Monitor className="w-5 h-5" />
              Customer Display
            </button>
            <button
              onClick={loadDailyReport}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              <Icons.FileText className="w-5 h-5" />
              Daily Report
            </button>
            {pendingSalesCount > 0 && (
              <button
                onClick={handleManualSync}
                disabled={isSyncing || !isOnline}
                className="flex items-center gap-2 bg-orange-50 hover:bg-orange-100 px-3 py-2 rounded-lg border border-orange-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSyncing ? (
                  <>
                    <Icons.RefreshCw className="w-4 h-4 text-orange-600 animate-spin" />
                    <span className="text-sm font-medium text-orange-900">Syncing...</span>
                  </>
                ) : (
                  <>
                    <Icons.Clock className="w-4 h-4 text-orange-600" />
                    <span className="text-sm font-medium text-orange-900">
                      {pendingSalesCount} pending sync
                    </span>
                    <Icons.RefreshCw className="w-4 h-4 text-orange-600" />
                  </>
                )}
              </button>
            )}
            {isOnline ? (
              <div className="flex items-center gap-2 text-green-600">
                <Icons.Wifi className="w-5 h-5" />
                <span className="text-sm font-medium">Online</span>
              </div>
            ) : (
              <button
                onClick={handleRetryConnection}
                disabled={isCheckingConnection}
                className="flex items-center gap-2 text-orange-600 hover:text-orange-700 px-3 py-2 rounded-lg hover:bg-orange-50 transition-colors disabled:opacity-50"
              >
                <Icons.WifiOff className="w-5 h-5" />
                <span className="text-sm font-medium">
                  {isCheckingConnection ? 'Checking...' : 'Offline'}
                </span>
                <Icons.RefreshCw className={`w-4 h-4 ${isCheckingConnection ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-gray-400">Loading items...</div>
          </div>
        ) : (
          <>
            <div className="w-72 bg-white border-r overflow-y-auto">
              <div className="p-4">
                <h2 className="text-xl font-semibold text-gray-900 mb-4">Categories</h2>
                <div className="space-y-3">
                  {categories.map(category => (
                    <button
                      key={category.id}
                      onClick={() => setSelectedCategory(category)}
                      className={`w-full p-6 rounded-xl font-bold text-white transition-all text-lg ${
                        selectedCategory?.id === category.id
                          ? 'ring-4 ring-offset-2 ring-gray-900 shadow-lg scale-105'
                          : 'hover:shadow-lg opacity-90 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: category.color }}
                    >
                      <span className="text-lg">{category.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {selectedCategory ? (
                <>
                  <h2 className="text-2xl font-bold text-gray-900 mb-6">
                    {selectedCategory.name}
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-5">
                    {displayedItems.map(item => {
                      const currentTier = isStaffMode ? 3 : (selectedLocation?.default_price_tier || 1);
                      const prices = item.variants.map(v => {
                        switch (currentTier) {
                          case 2: return v.price_2;
                          case 3: return v.staff_price;
                          default: return v.price;
                        }
                      });
                      const minPrice = Math.min(...prices);
                      const maxPrice = Math.max(...prices);
                      const priceDisplay = minPrice === maxPrice
                        ? `${minPrice.toLocaleString()} IQD`
                        : `${minPrice.toLocaleString()} - ${maxPrice.toLocaleString()} IQD`;

                      return (
                        <button
                          key={item.id}
                          onClick={() => handleItemClick(item)}
                          className="bg-white rounded-2xl shadow-md border-2 border-gray-200 hover:shadow-xl hover:border-blue-500 transition-all overflow-hidden text-left active:scale-95 min-h-[140px]"
                        >
                          <div className="p-6">
                            <h3 className="font-bold text-gray-900 text-xl leading-tight mb-4">{item.name}</h3>
                            <div className="flex items-center justify-between">
                              <span className="text-2xl font-bold text-blue-600">{priceDisplay}</span>
                              {item.variants.length > 1 && (
                                <span className="text-sm text-gray-500 font-semibold bg-gray-100 px-3 py-1.5 rounded-lg">
                                  {item.variants.length} sizes
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-center h-full">
                  <div className="text-center text-gray-400">
                    <Icons.ArrowLeft className="w-16 h-16 mx-auto mb-4 rotate-180" />
                    <p className="text-lg">Select a category to view items</p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}


        <div className="w-80 bg-white border-l shadow-lg flex flex-col">
          <div className="p-4 border-b">
            <h2 className="text-xl font-bold text-gray-900 mb-3">Cart</h2>
            <button
              onClick={() => setIsStaffMode(!isStaffMode)}
              className={`w-full py-4 px-4 rounded-xl font-semibold text-lg transition-all shadow-md ${
                isStaffMode
                  ? 'bg-green-600 hover:bg-green-700 text-white'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Icons.Users className="w-5 h-5" />
                <span>{isStaffMode ? 'Staff Mode ON' : 'Staff Mode OFF'}</span>
              </div>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {cart.length === 0 ? (
              <div className="text-center text-gray-400 mt-12">
                <Icons.ShoppingCart className="w-12 h-12 mx-auto mb-3" />
                <p className="text-sm">Cart is empty</p>
              </div>
            ) : (
              <div className="space-y-3">
                {cart.map(ci => (
                  <div
                    key={ci.location_item_id}
                    className="bg-gray-50 p-3 rounded-lg"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex-1 pr-2">
                        <h3 className="font-semibold text-gray-900 text-sm leading-tight">{ci.item.name}</h3>
                        {ci.variant_label && (
                          <p className="text-xs text-gray-500 uppercase font-medium mt-0.5">{ci.variant_label}</p>
                        )}
                      </div>
                      <div className="text-right font-bold text-gray-900 text-sm whitespace-nowrap">
                        {(ci.price * ci.quantity).toLocaleString()} IQD
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-sm text-gray-600 font-medium">{ci.price.toLocaleString()} IQD each</span>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => updateQuantity(ci.location_item_id, ci.quantity - 1)}
                          className="w-10 h-10 bg-white hover:bg-gray-100 border-2 border-gray-300 rounded-lg flex items-center justify-center active:scale-95 transition-all"
                        >
                          <Icons.Minus className="w-5 h-5" />
                        </button>
                        <span className="w-8 text-center font-bold text-lg">{ci.quantity}</span>
                        <button
                          onClick={() => updateQuantity(ci.location_item_id, ci.quantity + 1)}
                          className="w-10 h-10 bg-white hover:bg-gray-100 border-2 border-gray-300 rounded-lg flex items-center justify-center active:scale-95 transition-all"
                        >
                          <Icons.Plus className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {cart.length > 0 && (
            <div className="border-t p-4 space-y-3">
              <div className="mb-4">
                <label className="text-sm font-bold text-gray-700 block mb-3">Payment Currency</label>
                <div className="grid grid-cols-3 gap-3">
                  {Array.from(new Set(exchangeRates.map(r => r.currency_code))).map(currencyCode => {
                    const rate = exchangeRates.find(r => r.currency_code === currencyCode);
                    return (
                      <button
                        key={currencyCode}
                        onClick={() => setSelectedCurrency(currencyCode)}
                        className={`py-4 px-3 text-base font-bold rounded-xl transition-all shadow-md ${
                          selectedCurrency === currencyCode
                            ? 'bg-blue-600 text-white ring-4 ring-blue-300'
                            : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                      >
                        {currencyCode}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 text-base">
                {(() => {
                  const { subtotal, total, discountAmount, totalBeforeRounding } = calculateTotal();
                  const discount = selectedDiscount ? discounts.find(d => d.id === selectedDiscount) : null;
                  const roundingAmount = total - totalBeforeRounding;

                  return (
                    <>
                      {selectedDiscount && discount && (
                        <>
                          <div className="flex justify-between text-gray-700">
                            <span>Subtotal:</span>
                            <span>{subtotal.toLocaleString()} IQD</span>
                          </div>
                          <div className="flex justify-between text-green-600 font-semibold">
                            <span>Discount ({discount.percentage}%):</span>
                            <span>-{discountAmount.toLocaleString()} IQD</span>
                          </div>
                          <div className="border-t pt-1.5"></div>
                        </>
                      )}
                      {!selectedDiscount && roundingAmount > 0 && (
                        <div className="flex justify-between text-gray-600 text-sm">
                          <span>Subtotal:</span>
                          <span>{totalBeforeRounding.toLocaleString()} IQD</span>
                        </div>
                      )}
                      {roundingAmount > 0 && (
                        <div className="flex justify-between text-gray-600 text-sm">
                          <span>Rounded to 250:</span>
                          <span>+{roundingAmount.toLocaleString()} IQD</span>
                        </div>
                      )}
                      <div className="flex justify-between text-2xl font-bold text-gray-900">
                        <span>Total:</span>
                        <span>{total.toLocaleString()} IQD</span>
                      </div>
                    </>
                  );
                })()}
              </div>

              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => processSale('cash')}
                    disabled={isProcessing}
                    className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-bold py-5 rounded-xl transition-colors shadow-lg text-lg active:scale-95"
                  >
                    Cash
                  </button>
                  <button
                    onClick={handleCashPayment}
                    disabled={isProcessing}
                    className="bg-green-700 hover:bg-green-800 disabled:bg-gray-400 text-white font-bold py-5 rounded-xl transition-colors shadow-lg text-lg active:scale-95"
                  >
                    Cash + Change
                  </button>
                </div>
                <button
                  onClick={handleCardPayment}
                  disabled={isProcessing}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white font-bold py-5 rounded-xl transition-colors shadow-lg text-lg active:scale-95"
                >
                  Card
                </button>
                <button
                  onClick={clearCart}
                  disabled={isProcessing}
                  className="w-full bg-gray-200 hover:bg-gray-300 disabled:bg-gray-100 text-gray-700 font-bold py-4 rounded-xl transition-colors text-base active:scale-95"
                >
                  Clear Cart
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedItemForModal && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedItemForModal(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[80vh] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-gray-200 bg-gray-50">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold text-gray-900">{selectedItemForModal.name}</h2>
                <button
                  onClick={() => setSelectedItemForModal(null)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <Icons.X className="w-6 h-6" />
                </button>
              </div>
              <p className="text-sm text-gray-600 mt-1">Select a size</p>
            </div>

            <div className="p-6 space-y-3 overflow-y-auto max-h-[60vh]">
              {selectedItemForModal.variants.map((variant, idx) => {
                const currentTier = isStaffMode ? 3 : (selectedLocation?.default_price_tier || 1);
                const displayPrice = currentTier === 2 ? variant.price_2 : currentTier === 3 ? variant.staff_price : variant.price;
                return (
                  <button
                    key={variant.location_item_id}
                    onClick={() => addToCart(selectedItemForModal, idx)}
                    className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white rounded-xl p-5 transition-all hover:shadow-lg active:scale-98"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xl font-bold uppercase tracking-wide">
                        {variant.variant_label || 'Standard'}
                      </span>
                      <span className="text-3xl font-bold">
                        ${displayPrice.toFixed(2)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {showReport && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowReport(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-gray-200 bg-gradient-to-r from-blue-600 to-blue-700">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-white">Daily Sales Report</h2>
                  <p className="text-blue-100 text-sm mt-1">
                    {userInfo && `${userInfo.username} • ${userInfo.location} • Shift ${userInfo.shift}`}
                  </p>
                  <p className="text-blue-100 text-sm">
                    {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                </div>
                <button
                  onClick={() => setShowReport(false)}
                  className="text-white hover:text-blue-100 transition-colors"
                >
                  <Icons.X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="p-6" id="daily-report-content">
              <div className="hidden print-only" style={{ display: 'none' }}>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Daily Sales Report</h2>
                <p className="text-gray-700 text-sm">
                  {userInfo && `${userInfo.username} • ${userInfo.location} • Shift ${userInfo.shift}`}
                </p>
                <p className="text-gray-700 text-sm mb-4">
                  {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
                <hr className="my-4" />
              </div>
              {reportData.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  <Icons.Receipt className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No sales recorded yet today</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {reportData.map((item) => (
                    <div
                      key={item.payment_method}
                      className="bg-gray-50 rounded-xl p-5 border border-gray-200"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          {item.payment_method === 'cash' ? (
                            <Icons.Banknote className="w-8 h-8 text-green-600" />
                          ) : (
                            <Icons.CreditCard className="w-8 h-8 text-blue-600" />
                          )}
                          <span className="text-lg font-bold text-gray-900 uppercase">
                            {item.payment_method}
                          </span>
                        </div>
                        <div className="text-right">
                          <p className="text-sm text-gray-600">Receipts</p>
                          <p className="text-xl font-bold text-gray-900">
                            {parseInt(String(item.receipt_count))}
                          </p>
                        </div>
                      </div>
                      <div className="pt-3 border-t border-gray-300">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-gray-600">Total Amount</span>
                          <span className="text-2xl font-bold text-gray-900">
                            {parseFloat(String(item.total_amount)).toLocaleString()} IQD
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-5 mt-6">
                    <div className="flex items-center justify-between">
                      <span className="text-lg font-bold text-white">GRAND TOTAL</span>
                      <span className="text-3xl font-bold text-white">
                        {reportData.reduce((sum, item) => sum + parseFloat(String(item.total_amount)), 0).toLocaleString()} IQD
                      </span>
                    </div>
                    <div className="mt-2 text-blue-100 text-sm">
                      Total Receipts: {reportData.reduce((sum, item) => sum + parseInt(String(item.receipt_count)), 0)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t bg-gray-50 flex gap-3">
              <button
                onClick={() => setShowReport(false)}
                className="flex-1 px-4 py-3 bg-white border border-gray-300 text-gray-700 font-semibold rounded-lg hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => ReceiptPrinter.printDailyReport()}
                className="flex-1 px-4 py-3 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
              >
                <Icons.Printer className="w-5 h-5" />
                Print
              </button>
            </div>
          </div>
        </div>
      )}

      {notification && (
        <div className="fixed top-6 left-1/2 transform -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="bg-green-600 text-white rounded-xl shadow-2xl p-6 min-w-[400px] border-4 border-green-700">
            <div className="flex items-center gap-4 mb-3">
              <div className="bg-white rounded-full p-3">
                <Icons.CheckCircle className="w-8 h-8 text-green-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-bold">{notification.message}</h3>
                <p className="text-green-100 text-sm mt-1">Receipt: {notification.receiptNumber}</p>
              </div>
            </div>
            <div className="bg-green-700 rounded-lg p-3 mt-3">
              <div className="flex items-center justify-between">
                <span className="text-green-100 font-medium">Total Amount</span>
                <span className="text-3xl font-bold">{notification.total.toLocaleString()} IQD</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {showDenominationModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="p-4 border-b flex-shrink-0">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xl font-bold text-gray-900">Select Payment Amount</h3>
                <button
                  onClick={() => {
                    setShowDenominationModal(false);
                    setChangeInfo(null);
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <Icons.X className="w-6 h-6" />
                </button>
              </div>
              <div className="bg-blue-50 p-3 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-blue-900 font-medium">Total Due:</span>
                  <span className="text-xl font-bold text-blue-900">{calculateTotal().total.toLocaleString()} IQD</span>
                </div>
              </div>
            </div>

            <div className="p-4 overflow-y-auto flex-1">
              <div className="mb-3">
                <label className="text-sm font-semibold text-gray-700 block mb-2">
                  Select bills/denominations ({getExchangeRate(selectedCurrency, 'cash')?.symbol || selectedCurrency})
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {getExchangeRate(selectedCurrency, 'cash')
                    ?.denominations.map((denom) => (
                      <button
                        key={denom}
                        onClick={() => handleDenominationAdd(denom)}
                        className="py-5 px-3 text-lg font-bold rounded-xl transition-all bg-gray-100 text-gray-900 hover:bg-blue-100 hover:scale-105 active:scale-95 shadow-md"
                      >
                        {denom.toLocaleString()}
                      </button>
                    ))}
                </div>
              </div>

              {selectedDenominations.length > 0 && (
                <div className="mb-3">
                  <label className="text-sm font-semibold text-gray-700 block mb-2">
                    Selected Bills ({selectedDenominations.length})
                  </label>
                  <div className="bg-gray-50 rounded-xl p-3 border-2 border-gray-200 max-h-24 overflow-y-auto">
                    <div className="flex flex-wrap gap-2">
                      {selectedDenominations.map((denom, index) => (
                        <div
                          key={index}
                          className="bg-blue-600 text-white px-3 py-1.5 rounded-lg font-bold flex items-center gap-2 text-sm"
                        >
                          <span>{denom.toLocaleString()}</span>
                          <button
                            onClick={() => handleDenominationRemove(index)}
                            className="hover:bg-blue-700 rounded-full p-0.5 transition-colors"
                          >
                            <Icons.X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {changeInfo && (
                <div className="bg-green-50 border-2 border-green-500 rounded-xl p-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-green-900 font-medium">Total Paid:</span>
                      <span className="text-green-900 font-bold">
                        {changeInfo.totalPaid.toLocaleString()} {changeInfo.currency}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-green-900 font-medium">In IQD:</span>
                      <span className="text-green-900 font-bold">
                        {(changeInfo.totalPaid * (getExchangeRate(selectedCurrency, 'cash')?.rate_to_iqd || 1)).toLocaleString()} IQD
                      </span>
                    </div>
                    <div className="border-t-2 border-green-300 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-bold text-green-900">Change to Return:</span>
                        <span className={`text-2xl font-bold ${changeInfo.change >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                          {changeInfo.change.toLocaleString()} IQD
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t bg-gray-50 flex gap-3 flex-shrink-0">
              <button
                onClick={() => {
                  setShowDenominationModal(false);
                  setChangeInfo(null);
                  setSelectedDenominations([]);
                }}
                className="flex-1 px-6 py-4 bg-white border-2 border-gray-300 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-colors text-lg active:scale-95"
              >
                Cancel
              </button>
              <button
                onClick={confirmCashPayment}
                disabled={!changeInfo || changeInfo.change < 0}
                className="flex-1 px-6 py-4 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed text-lg active:scale-95"
              >
                Confirm Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {showCardPaymentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="p-6 border-b bg-gradient-to-r from-blue-600 to-blue-700">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-white rounded-full p-3">
                    <Icons.CreditCard className="w-8 h-8 text-blue-600" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold text-white">Card Payment</h3>
                    <p className="text-blue-100 text-sm">Amount to charge</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCardPaymentModal(false)}
                  className="text-white hover:text-blue-100 transition-colors"
                >
                  <Icons.X className="w-6 h-6" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {(() => {
                const cardPayment = calculateCardPaymentUSD();
                return (
                  <>
                    <div className="bg-green-50 rounded-xl p-6 border-2 border-green-500 shadow-lg">
                      <div className="flex items-center gap-2 mb-3">
                        <Icons.CreditCard className="w-6 h-6 text-green-600" />
                        <p className="text-sm text-green-900 font-bold uppercase">Enter This Amount in Card Reader</p>
                      </div>
                      <p className="text-6xl font-bold text-green-900 mb-2">
                        ${cardPayment.usd.toFixed(2)}
                      </p>
                      <p className="text-sm text-green-700 font-medium">
                        USD Amount
                      </p>
                    </div>

                    <div className="bg-gray-50 rounded-xl p-4 border border-gray-300">
                      <div className="flex justify-between items-center mb-2">
                        <p className="text-xs text-gray-600 font-medium uppercase">Reference</p>
                        <p className="text-xs text-gray-500">Rate: 1 USD = {cardPayment.rate.toLocaleString()} IQD</p>
                      </div>
                      <div className="flex justify-between items-baseline">
                        <p className="text-sm text-gray-600">Total (IQD)</p>
                        <p className="text-2xl font-bold text-gray-900">
                          {cardPayment.iqd.toLocaleString()} IQD
                        </p>
                      </div>
                    </div>

                    <div className="bg-blue-50 border-2 border-blue-400 rounded-xl p-4">
                      <div className="flex items-start gap-3">
                        <Icons.Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                        <div className="text-sm text-blue-900">
                          <p className="font-semibold mb-1">Card Payment Instructions</p>
                          <p>Enter the <span className="font-bold">${cardPayment.usd.toFixed(2)} USD</span> amount shown above into your card reader to process this payment.</p>
                        </div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="p-6 border-t bg-gray-50 flex gap-3">
              <button
                onClick={() => setShowCardPaymentModal(false)}
                className="flex-1 px-6 py-4 bg-white border-2 border-gray-300 text-gray-700 font-bold rounded-xl hover:bg-gray-50 transition-colors text-lg active:scale-95"
              >
                Cancel
              </button>
              <button
                onClick={confirmCardPayment}
                disabled={isProcessing}
                className="flex-1 px-6 py-4 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-lg active:scale-95"
              >
                <Icons.CheckCircle className="w-6 h-6" />
                Confirm Payment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
