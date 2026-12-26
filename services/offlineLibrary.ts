import { supabase } from '../supabaseClient';
import type { Song, StandingOrder } from '../types';
import { fetchAllRows } from './fetchAllRows';

/**
 * A copy of the hymns and the constitution kept on this device for use without internet.
 * It can be opened without a PIN, so never add personal records (diary, counseling, members) here.
 */

export interface SavedDocument {
  id: string;
  filename: string;
  content: { id: string; text: string; page?: number }[];
}

export interface OfflineLibraryStatus {
  savedAt: string;
  songCount: number;
  hasConstitution: boolean;
}

const DB_NAME = 'ministryManager.offlineLibrary';
const STORE = 'library';
const DOCUMENT_IDS = ['standing_orders', 'standing_orders_draft'];
const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withStore = async <T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void) => {
  const db = await openDatabase();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request ? request.result : undefined);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
};

const read = async <T>(key: string): Promise<T | null> => {
  try {
    return ((await withStore('readonly', (store) => store.get(key))) as T | undefined) ?? null;
  } catch (error) {
    console.warn('Could not read the offline library:', error);
    return null;
  }
};

export const getOfflineStatus = () => read<OfflineLibraryStatus>('status');
export const getOfflineSongs = () => read<Song[]>('songs');
export const getOfflineStandingOrders = () => read<StandingOrder[]>('standingOrders');

export const getOfflineDocuments = async () => (await read<SavedDocument[]>('documents')) ?? [];

export const getOfflineDocument = async (id: string) =>
  (await getOfflineDocuments()).find((document) => document.id === id) ?? null;

export const clearOfflineLibrary = async () => {
  try {
    await withStore('readwrite', (store) => {
      store.clear();
    });
  } catch (error) {
    console.warn('Could not clear the offline library:', error);
  }
};

export const saveOfflineLibrary = async (): Promise<OfflineLibraryStatus> => {
  const [songs, standingOrders, documentsResult] = await Promise.all([
    fetchAllRows<Song>('songs'),
    fetchAllRows<StandingOrder>('standing_orders'),
    supabase.from('uploaded_documents').select('id,filename,content').in('id', DOCUMENT_IDS),
  ]);
  if (documentsResult.error) throw documentsResult.error;

  const documents = ((documentsResult.data ?? []) as SavedDocument[])
    .filter((document) => Array.isArray(document.content) && document.content.length > 0);
  const status: OfflineLibraryStatus = {
    savedAt: new Date().toISOString(),
    songCount: songs.length,
    hasConstitution: documents.length > 0 || standingOrders.length > 0,
  };

  // One transaction, so a failure part-way keeps the previous copy whole.
  await withStore('readwrite', (store) => {
    store.put(songs, 'songs');
    store.put(standingOrders, 'standingOrders');
    store.put(documents, 'documents');
    store.put(status, 'status');
  });

  // Ask the browser not to delete the copy when the device runs low on space.
  void navigator.storage?.persist?.().catch(() => undefined);

  return status;
};

export const refreshOfflineLibraryIfStale = async () => {
  if (!navigator.onLine) return;
  const status = await getOfflineStatus();
  if (status && Date.now() - Date.parse(status.savedAt) < REFRESH_AFTER_MS) return;

  try {
    await saveOfflineLibrary();
  } catch (error) {
    console.warn('Could not save hymns and constitution for offline use:', error);
  }
};
