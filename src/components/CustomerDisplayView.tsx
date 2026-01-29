import { useState, useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface CartItem {
  id: string;
  name: string;
  quantity: number;
  price: number;
  total: number;
}

interface CustomerDisplayData {
  items: CartItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  total: number;
  paymentCompleted?: boolean;
}

export default function CustomerDisplayView() {
  const [displayData, setDisplayData] = useState<CustomerDisplayData>({
    items: [],
    subtotal: 0,
    discountPercent: 0,
    discountAmount: 0,
    total: 0,
    paymentCompleted: false,
  });
  const [showThankYou, setShowThankYou] = useState(false);

  useEffect(() => {
    console.log('Customer display initialized');

    const loadData = () => {
      try {
        const stored = localStorage.getItem('pos-customer-display');
        console.log('Reading from localStorage:', stored);
        if (stored) {
          const data = JSON.parse(stored) as CustomerDisplayData;
          console.log('Parsed data:', data);
          if (data.paymentCompleted) {
            setShowThankYou(true);
            setTimeout(() => {
              setShowThankYou(false);
              setDisplayData({
                items: [],
                subtotal: 0,
                discountPercent: 0,
                discountAmount: 0,
                total: 0,
                paymentCompleted: false,
              });
            }, 5000);
          } else {
            setDisplayData(data);
            setShowThankYou(false);
          }
        }
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };

    const handleStorageChange = (event: StorageEvent) => {
      console.log('Storage event received:', event.key, event.newValue);
      if (event.key === 'pos-customer-display') {
        loadData();
      }
    };

    const handleCustomEvent = () => {
      console.log('Custom pos-update event received');
      loadData();
    };

    loadData();

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('pos-update', handleCustomEvent);

    const pollInterval = setInterval(loadData, 500);

    return () => {
      console.log('Customer display cleanup');
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('pos-update', handleCustomEvent);
      clearInterval(pollInterval);
    };
  }, []);

  if (showThankYou) {
    return (
      <div className="h-screen w-screen bg-gradient-to-br from-green-500 to-green-600 flex flex-col items-center justify-center p-12">
        <CheckCircle2 className="w-48 h-48 text-white mb-8 animate-bounce" />
        <h1 className="text-9xl font-black text-white mb-6 text-center">
          THANK YOU!
        </h1>
        <p className="text-5xl font-bold text-white/90 text-center">
          Have a great day!
        </p>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-gradient-to-br from-gray-900 to-gray-800 text-white flex flex-col overflow-hidden">
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 py-8 px-12 shadow-2xl">
        <h1 className="text-7xl font-black text-white tracking-tight">
          NOW SERVING
        </h1>
      </div>

      <div className="flex-1 overflow-auto p-12">
        {displayData.items.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <p className="text-6xl font-bold text-gray-500 text-center">
              Welcome!<br />
              <span className="text-4xl">Your items will appear here</span>
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {displayData.items.map((item) => (
              <div
                key={item.id}
                className="bg-gray-800/50 rounded-2xl p-8 border-2 border-gray-700 hover:border-blue-500 transition-colors"
              >
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-5xl font-bold text-white flex-1">
                    {item.name}
                  </h3>
                  <div className="text-right ml-8">
                    <div className="text-6xl font-black text-blue-400">
                      {item.total.toLocaleString()} IQD
                    </div>
                  </div>
                </div>
                <div className="flex gap-8 text-3xl text-gray-400 font-medium">
                  <span>Qty: {item.quantity}</span>
                  <span>×</span>
                  <span>{item.price.toLocaleString()} IQD each</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {displayData.items.length > 0 && (
        <div className="bg-gradient-to-r from-gray-900 to-black border-t-4 border-blue-500 px-12 py-10 shadow-2xl">
          {displayData.discountPercent > 0 && (
            <div className="flex justify-between items-center mb-6 pb-6 border-b-2 border-gray-700">
              <span className="text-4xl font-bold text-green-400">
                Discount ({displayData.discountPercent}%)
              </span>
              <span className="text-5xl font-black text-green-400">
                -{displayData.discountAmount.toLocaleString()} IQD
              </span>
            </div>
          )}

          <div className="flex justify-between items-center">
            <span className="text-6xl font-black text-white uppercase tracking-wide">
              TOTAL
            </span>
            <span className="text-8xl font-black text-blue-400">
              {displayData.total.toLocaleString()} IQD
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
