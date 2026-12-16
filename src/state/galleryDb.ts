import type { BouquetSnapshot } from '../types/bouquet';

export const MAX_GALLERY_ITEMS = 50;

const DB_NAME = 'petalcraft_gallery_db';
const DB_VERSION = 1;
const STORE_NAME = 'bouquets';

export interface SavedBouquetRecord {
  id: string;
  createdAt: number;
  title: string;
  snapshot: BouquetSnapshot;
  thumbnailBlob: Blob;
}

export type GalleryErrorCode = 'storage_unavailable' | 'limit_reached' | 'io_error';

export class GalleryStorageError extends Error {
  public readonly code: GalleryErrorCode;
  constructor(code: GalleryErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new GalleryStorageError('storage_unavailable', 'IndexedDB is unavailable'));
      return;
    }
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () =>
        reject(new GalleryStorageError('storage_unavailable', 'Failed to open IndexedDB'));
    } catch {
      reject(new GalleryStorageError('storage_unavailable', 'IndexedDB blocked in current mode'));
    }
  });
}

export async function listSavedBouquets(): Promise<SavedBouquetRecord[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const items = (req.result as SavedBouquetRecord[]) ?? [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    req.onerror = () => reject(new GalleryStorageError('io_error', 'Failed to list bouquets'));
    tx.oncomplete = () => db.close();
  });
}

export async function saveBouquetToGallery(
  snapshot: BouquetSnapshot,
  thumbnailBlob: Blob,
  titlePrefix: string
): Promise<SavedBouquetRecord> {
  const existing = await listSavedBouquets();
  if (existing.length >= MAX_GALLERY_ITEMS) {
    throw new GalleryStorageError('limit_reached', `Maximum ${MAX_GALLERY_ITEMS} saved bouquets reached`);
  }

  const now = Date.now();
  const nextNumber = existing.length + 1;
  const record: SavedBouquetRecord = {
    id: `bq_${now}_${nextNumber}`,
    createdAt: now,
    title: `${titlePrefix} #${nextNumber}`,
    snapshot: {
      vaseId: snapshot.vaseId,
      moodId: snapshot.moodId,
      bouquetSeed: snapshot.bouquetSeed,
      stems: snapshot.stems.map((s) => ({
        ...s,
        desired: { ...s.desired },
        resolved: { ...s.resolved },
      })),
    },
    thumbnailBlob,
  };

  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(new GalleryStorageError('io_error', 'Failed to save bouquet'));
    };
  });
}

export async function deleteSavedBouquet(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(new GalleryStorageError('io_error', 'Failed to delete bouquet'));
    };
  });
}
