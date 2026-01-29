import { useState, useEffect } from 'react';
import { supabase } from './lib/supabase';
import POSView from './components/POSView';
import AdminView from './components/AdminView';
import SalesView from './components/SalesView';
import LoginView from './components/LoginView';
import CustomerDisplayView from './components/CustomerDisplayView';
import * as Icons from 'lucide-react';
import type { User } from '@supabase/supabase-js';

type View = 'pos' | 'admin' | 'sales';

interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'cashier';
  is_active: boolean;
}

function App() {
  const [currentView, setCurrentView] = useState<View>('admin');
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const isCustomerDisplay = window.location.search.includes('customer-display=true');

  if (isCustomerDisplay) {
    return <CustomerDisplayView />;
  }

  useEffect(() => {
    let authListener: any = null;
    let loadingTimeout: number | null = null;

    const initApp = async () => {
      try {
        loadingTimeout = window.setTimeout(() => {
          console.warn('App initialization timeout - showing content');
          setLoading(false);
        }, 5000);

        const { data: { session }, error } = await supabase.auth.getSession();

        if (error) {
          console.error('Error getting session:', error);
          if (loadingTimeout) clearTimeout(loadingTimeout);
          setLoading(false);
          return;
        }

        if (session?.user) {
          setUser(session.user);
          const { data: profile } = await supabase
            .from('user_profiles')
            .select('*')
            .eq('id', session.user.id)
            .maybeSingle();

          if (profile) {
            setUserProfile(profile);
            if (profile.role === 'admin') {
              setCurrentView('admin');
            } else {
              setCurrentView('pos');
            }
          }
        }

        const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
          if (session?.user) {
            setUser(session.user);
            const { data: profile } = await supabase
              .from('user_profiles')
              .select('*')
              .eq('id', session.user.id)
              .maybeSingle();

            if (profile) {
              setUserProfile(profile);
              if (profile.role === 'admin') {
                setCurrentView('admin');
              } else {
                setCurrentView('pos');
              }
            }
          } else {
            setUser(null);
            setUserProfile(null);
          }
        });

        authListener = data;
        if (loadingTimeout) clearTimeout(loadingTimeout);
        setLoading(false);
      } catch (error) {
        console.error('Error initializing app:', error);
        if (loadingTimeout) clearTimeout(loadingTimeout);
        setLoading(false);
      }
    };

    initApp();

    return () => {
      if (loadingTimeout) clearTimeout(loadingTimeout);
      if (authListener?.subscription) {
        authListener.subscription.unsubscribe();
      }
    };
  }, []);

  const checkUser = async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (error) {
        console.error('Error getting session:', error);
        return;
      }

      if (session?.user) {
        setUser(session.user);
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        if (profile) {
          setUserProfile(profile);
          if (profile.role === 'admin') {
            setCurrentView('admin');
          } else {
            setCurrentView('pos');
          }
        }
      }
    } catch (error) {
      console.error('Error checking user:', error);
    }
  };

  const handleLogout = async () => {
    try {
      console.log('Logout initiated...');

      localStorage.clear();

      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('Error signing out:', error);
        alert('Error signing out. Please try again.');
        return;
      }

      console.log('Logout successful');
      setUser(null);
      setUserProfile(null);
      setCurrentView('pos');
    } catch (error) {
      console.error('Error during logout:', error);
      alert('Error during logout. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex items-center gap-3">
          <Icons.Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <span className="text-lg text-gray-600">Loading...</span>
        </div>
      </div>
    );
  }

  if (!user || !userProfile) {
    return <LoginView onLoginSuccess={checkUser} />;
  }

  const isAdmin = userProfile.role === 'admin';

  return (
    <div className="h-full bg-gray-50 flex flex-col overflow-hidden">
      <nav className="bg-white border-b shadow-sm">
        <div className="px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Icons.ShoppingBag className="w-8 h-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">Point of Sale</h1>
            </div>
            <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-lg">
              <Icons.User className="w-4 h-4 text-gray-600" />
              <span className="text-sm text-gray-700">{userProfile.full_name || userProfile.email}</span>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                isAdmin ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
              }`}>
                {isAdmin ? 'Admin' : 'Cashier'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isAdmin && (
              <button
                onClick={() => setCurrentView('pos')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                  currentView === 'pos'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Icons.ShoppingCart className="w-5 h-5" />
                POS
              </button>
            )}
            {isAdmin && (
              <>
                <button
                  onClick={() => setCurrentView('admin')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                    currentView === 'admin'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Icons.Settings className="w-5 h-5" />
                  Admin
                </button>
                <button
                  onClick={() => setCurrentView('sales')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                    currentView === 'sales'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <Icons.BarChart3 className="w-5 h-5" />
                  Sales
                </button>
              </>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-4 py-2 rounded-lg font-medium bg-red-100 text-red-700 hover:bg-red-200 transition-colors"
            >
              <Icons.LogOut className="w-5 h-5" />
              Logout
            </button>
          </div>
        </div>
      </nav>

      {!isAdmin && currentView === 'pos' && <POSView />}
      {isAdmin && currentView === 'admin' && <AdminView />}
      {isAdmin && currentView === 'sales' && <SalesView />}
    </div>
  );
}

export default App;
