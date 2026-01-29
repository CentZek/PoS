import { Sale, SaleItem } from '../types';

const DB_NAME = 'pos_offline_db';
const DB_VERSION = 1;
const SALES_STORE = 'pending_sales';

export interface PendingSale {
  sale: Omit<Sale, 'id' | 'created_at'>;
  saleItems: Omit<SaleItem, 'id' | 'sale_id' | 'created_at'>[];
  timestamp: number;
  cashier_id?: string;
  cashier_username?: string;
  shift?: string;
  location?: string;
}

class OfflineStorage {
  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(SALES_STORE)) {
          db.createObjectStore(SALES_STORE, { keyPath: 'timestamp' });
        }
      };
    });
  }

  async savePendingSale(
    sale: Omit<Sale, 'id' | 'created_at'>,
    saleItems: Omit<SaleItem, 'id' | 'sale_id' | 'created_at'>[],
    metadata?: { cashier_id: string; cashier_username: string; shift: string; location: string }
  ): Promise<void> {
    if (!this.db) await this.init();

    const pendingSale: PendingSale = {
      sale,
      saleItems,
      timestamp: Date.now(),
      cashier_id: metadata?.cashier_id,
      cashier_username: metadata?.cashier_username,
      shift: metadata?.shift,
      location: metadata?.location,
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([SALES_STORE], 'readwrite');
      const store = transaction.objectStore(SALES_STORE);
      const request = store.add(pendingSale);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async getPendingSales(): Promise<PendingSale[]> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([SALES_STORE], 'readonly');
      const store = transaction.objectStore(SALES_STORE);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async deletePendingSale(timestamp: number): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([SALES_STORE], 'readwrite');
      const store = transaction.objectStore(SALES_STORE);
      const request = store.delete(timestamp);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async clearAllPendingSales(): Promise<void> {
    if (!this.db) await this.init();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction([SALES_STORE], 'readwrite');
      const store = transaction.objectStore(SALES_STORE);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

export const offlineStorage = new OfflineStorage();
