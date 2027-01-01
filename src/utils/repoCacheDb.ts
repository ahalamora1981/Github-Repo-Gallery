import type { AiGraphSnapshot, GitHubRepo } from '../types/github';

const DB_NAME = 'github_repo_gallery_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const REPO_CACHE_KEY = 'repo_cache_v1';
const AI_GRAPH_KEY = 'ai_graph_v1';

function openGalleryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readRepoCacheFromIdb(): Promise<Record<string, GitHubRepo> | null> {
  const db = await openGalleryDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(REPO_CACHE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val && typeof val === 'object') {
          resolve(val as Record<string, GitHubRepo>);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeRepoCacheToIdb(cache: Record<string, GitHubRepo>): Promise<boolean> {
  const db = await openGalleryDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(cache, REPO_CACHE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function readAiGraphFromIdb(): Promise<AiGraphSnapshot | null> {
  const db = await openGalleryDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(AI_GRAPH_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val && typeof val === 'object' && Array.isArray((val as AiGraphSnapshot).edges)) {
          resolve(val as AiGraphSnapshot);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
      tx.onabort = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function writeAiGraphToIdb(snapshot: AiGraphSnapshot | null): Promise<boolean> {
  const db = await openGalleryDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      if (snapshot === null) {
        store.delete(AI_GRAPH_KEY);
      } else {
        store.put(snapshot, AI_GRAPH_KEY);
      }
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}
