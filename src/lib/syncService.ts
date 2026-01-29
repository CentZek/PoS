import { supabase } from './supabase';
import { offlineStorage } from './offlineStorage';

class SyncService {
  private syncInterval: number | null = null;
  private connectivityCheckInterval: number | null = null;
  private isOnline: boolean = navigator.onLine;
  private isSyncing: boolean = false;
  private onSyncCallback: (() => void) | null = null;
  private onConnectionChangeCallback: ((isOnline: boolean) => void) | null = null;
  private failureCount: number = 0;
  private lastSyncAttempt: number = 0;
  private isCheckingConnectivity: boolean = false;
  private lastConnectivityCheck: number = 0;
  private consecutiveFailures: number = 0;
  private lastSuccessfulConnection: number = Date.now();

  init() {
    this.isOnline = navigator.onLine;
    console.log('SyncService initialized, browser online status:', navigator.onLine);

    window.addEventListener('online', () => {
      console.log('Browser online event detected - verifying database connection...');
      this.checkConnectivityAndSync();
    });

    window.addEventListener('offline', () => {
      console.log('Browser offline event detected');
      this.updateOnlineStatus(false);
    });

    this.startPeriodicSync();
    this.startConnectivityChecks();

    if (navigator.onLine) {
      setTimeout(() => {
        this.checkConnectivityAndSync();
      }, 1000);
    }
  }

  setOnSyncCallback(callback: () => void) {
    this.onSyncCallback = callback;
  }

  setOnConnectionChangeCallback(callback: (isOnline: boolean) => void) {
    this.onConnectionChangeCallback = callback;
  }

  private updateOnlineStatus(newStatus: boolean) {
    if (this.isOnline !== newStatus) {
      const timeSinceLastSuccess = Date.now() - this.lastSuccessfulConnection;
      const statusMsg = newStatus
        ? '🟢 ONLINE - Database connection restored'
        : `🔴 OFFLINE - ${this.consecutiveFailures} consecutive failures, ${Math.floor(timeSinceLastSuccess / 1000)}s since last success`;

      console.log(statusMsg);
      this.isOnline = newStatus;

      if (this.onConnectionChangeCallback) {
        this.onConnectionChangeCallback(newStatus);
      }
    }
  }

  private async checkConnectivityAndSync() {
    const wasOffline = !this.isOnline;
    const isConnected = await this.testConnectivity();

    if (isConnected && wasOffline) {
      console.log('Connection restored, triggering sync...');
      this.syncPendingSales();
    }
  }

  private startConnectivityChecks() {
    this.connectivityCheckInterval = window.setInterval(() => {
      this.testConnectivity();
    }, 10000);
  }

  startPeriodicSync() {
    this.syncInterval = window.setInterval(() => {
      if (this.isOnline && !this.isSyncing) {
        this.syncPendingSales();
      }
    }, 15000);
  }

  stopPeriodicSync() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    if (this.connectivityCheckInterval) {
      clearInterval(this.connectivityCheckInterval);
      this.connectivityCheckInterval = null;
    }
  }

  async syncPendingSales(): Promise<{ synced: number; failed: number }> {
    if (!this.isOnline || this.isSyncing) return { synced: 0, failed: 0 };

    const now = Date.now();
    const backoffDelay = Math.min(1000 * Math.pow(2, this.failureCount), 60000);

    if (now - this.lastSyncAttempt < backoffDelay) {
      console.log(`Sync backoff: waiting ${Math.ceil((backoffDelay - (now - this.lastSyncAttempt)) / 1000)}s`);
      return { synced: 0, failed: 0 };
    }

    this.lastSyncAttempt = now;
    this.isSyncing = true;
    let syncedCount = 0;
    let failedCount = 0;

    try {
      const pendingSales = await offlineStorage.getPendingSales();

      if (pendingSales.length === 0) {
        this.isSyncing = false;
        return { synced: 0, failed: 0 };
      }

      console.log(`Starting sync of ${pendingSales.length} pending sales...`);

      const BATCH_SIZE = 50;
      const MAX_CONCURRENT_BATCHES = 3;

      for (let i = 0; i < pendingSales.length; i += BATCH_SIZE * MAX_CONCURRENT_BATCHES) {
        const superBatch = pendingSales.slice(i, i + (BATCH_SIZE * MAX_CONCURRENT_BATCHES));
        const batches: typeof pendingSales[][] = [];

        for (let j = 0; j < superBatch.length; j += BATCH_SIZE) {
          batches.push(superBatch.slice(j, j + BATCH_SIZE));
        }

        await Promise.all(batches.map(async (batch) => {
          return Promise.all(batch.map(async (pending) => {
            try {
              if (!pending.cashier_id || !pending.cashier_username) {
                console.error(`✗ Missing cashier info for sale ${pending.sale.sale_number}`);
                failedCount++;
                return;
              }

              const { data: receiptNumber, error: syncError } = await supabase.rpc('sync_pending_sale', {
                p_cashier_id: pending.cashier_id,
                p_cashier_username: pending.cashier_username,
                p_shift: pending.shift || 'A',
                p_location: pending.location || 'K1',
                p_payment_method: pending.sale.payment_method,
                p_sale_date: pending.sale.sale_date,
                p_location_id: pending.sale.location_id,
                p_sale_number: pending.sale.sale_number,
                p_subtotal: pending.sale.subtotal,
                p_tax: pending.sale.tax,
                p_total: pending.sale.total,
                p_sale_items: pending.saleItems,
                p_price_tier: pending.sale.price_tier || 1,
              });

              if (syncError || !receiptNumber) {
                console.error('Error syncing sale:', syncError);
                throw syncError || new Error('Failed to sync sale');
              }

              await offlineStorage.deletePendingSale(pending.timestamp);
              syncedCount++;
              console.log(`✓ Synced sale ${pending.sale.sale_number} as receipt ${receiptNumber}`);
            } catch (error: any) {
              console.error(`✗ Failed to sync sale ${pending.sale.sale_number}:`, error.message || error);
              failedCount++;
            }
          }));
        }));
      }

      console.log(`Sync completed: ${syncedCount} successful, ${failedCount} failed`);

      if (syncedCount > 0) {
        this.failureCount = 0;
      } else if (failedCount > 0) {
        this.failureCount = Math.min(this.failureCount + 1, 6);
      }
    } catch (error) {
      console.error('Error during sync:', error);
      this.failureCount = Math.min(this.failureCount + 1, 6);
    }

    this.isSyncing = false;

    if (this.onSyncCallback) {
      this.onSyncCallback();
    }

    return { synced: syncedCount, failed: failedCount };
  }

  async getPendingSalesCount(): Promise<number> {
    try {
      const pendingSales = await offlineStorage.getPendingSales();
      return pendingSales.length;
    } catch {
      return 0;
    }
  }

  getOnlineStatus(): boolean {
    return this.isOnline;
  }

  getSyncingStatus(): boolean {
    return this.isSyncing;
  }

  async testConnectivity(): Promise<boolean> {
    const now = Date.now();
    const MIN_CHECK_INTERVAL = 3000;

    if (this.isCheckingConnectivity) {
      console.log('Connectivity check already in progress, skipping...');
      return this.isOnline;
    }

    if (now - this.lastConnectivityCheck < MIN_CHECK_INTERVAL) {
      console.log('Throttling connectivity check (too soon)');
      return this.isOnline;
    }

    this.isCheckingConnectivity = true;
    this.lastConnectivityCheck = now;

    try {
      if (!navigator.onLine) {
        console.log('Browser reports offline');
        this.consecutiveFailures++;
        this.updateOnlineStatus(false);
        return false;
      }

      if (!supabase || !supabase.from) {
        console.log('Supabase client not initialized');
        this.consecutiveFailures++;
        this.updateOnlineStatus(false);
        return false;
      }

      const abortController = new AbortController();
      const TIMEOUT_MS = 8000;

      const timeoutId = setTimeout(() => {
        abortController.abort();
      }, TIMEOUT_MS);

      try {
        const { data, error } = await supabase
          .from('locations')
          .select('id')
          .limit(1)
          .abortSignal(abortController.signal);

        clearTimeout(timeoutId);

        if (error) {
          console.log('Connectivity test query error:', error.message);
          this.consecutiveFailures++;
          this.updateOnlineStatus(false);
          return false;
        }

        console.log('✓ Connectivity test passed');
        this.consecutiveFailures = 0;
        this.lastSuccessfulConnection = Date.now();
        this.updateOnlineStatus(true);
        return true;
      } catch (queryError: any) {
        clearTimeout(timeoutId);

        if (queryError.name === 'AbortError') {
          console.log('Connectivity test timeout (8s)');
        } else {
          console.log('Connectivity test exception:', queryError.message);
        }

        this.consecutiveFailures++;
        this.updateOnlineStatus(false);
        return false;
      }
    } catch (error: any) {
      console.error('Connectivity test error:', error);
      this.consecutiveFailures++;
      this.updateOnlineStatus(false);
      return false;
    } finally {
      this.isCheckingConnectivity = false;
    }
  }

  async manualSync(): Promise<{ synced: number; failed: number }> {
    const isConnected = await this.testConnectivity();
    if (!isConnected) {
      throw new Error('No internet connection');
    }
    return await this.syncPendingSales();
  }

  async forceConnectivityCheck(): Promise<boolean> {
    const previousCheckTime = this.lastConnectivityCheck;
    this.lastConnectivityCheck = 0;

    try {
      return await this.testConnectivity();
    } finally {
      if (this.lastConnectivityCheck === 0) {
        this.lastConnectivityCheck = previousCheckTime;
      }
    }
  }

  getConnectionStatus() {
    return {
      isOnline: this.isOnline,
      isChecking: this.isCheckingConnectivity,
      isSyncing: this.isSyncing,
      consecutiveFailures: this.consecutiveFailures,
      lastSuccessfulConnection: this.lastSuccessfulConnection,
      timeSinceLastSuccess: Date.now() - this.lastSuccessfulConnection,
    };
  }
}

export const syncService = new SyncService();
