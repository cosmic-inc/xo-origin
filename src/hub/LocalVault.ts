/**
 * LocalVault.ts — IndexedDB Storage for Private Assets, Projects & Settings
 * Strictly local to the user's device with automatic localStorage fallback.
 */

import {
  DEFAULT_STUDIO_SETTINGS,
  type AssetRecord,
  type ProjectRecord,
  type StudioSettings,
} from './AssetSchema';

const DB_NAME = 'xo_origin_vault_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';
const SETTINGS_KEY = 'xo_origin_settings_v1';

export class LocalVault {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private openDB(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }

    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
            db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(STORE_ASSETS)) {
            db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  public getSettings(): StudioSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_STUDIO_SETTINGS };
      return { ...DEFAULT_STUDIO_SETTINGS, ...(JSON.parse(raw) as Partial<StudioSettings>) };
    } catch {
      return { ...DEFAULT_STUDIO_SETTINGS };
    }
  }

  public saveSettings(settings: StudioSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore quota errors
    }
  }

  public async listProjects(): Promise<ProjectRecord[]> {
    const db = await this.openDB();
    if (!db) return this.readFallback<ProjectRecord>('xo_fallback_projects');

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const store = tx.objectStore(STORE_PROJECTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as ProjectRecord[]) ?? [];
        resolve(list.sort((a, b) => b.updatedAt - a.updatedAt));
      };
      req.onerror = () => resolve([]);
    });
  }

  public async saveProject(project: ProjectRecord): Promise<void> {
    const db = await this.openDB();
    if (!db) {
      const list = this.readFallback<ProjectRecord>('xo_fallback_projects').filter((p) => p.id !== project.id);
      list.unshift(project);
      this.writeFallback('xo_fallback_projects', list);
      return;
    }

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  public async deleteProject(id: string): Promise<void> {
    const db = await this.openDB();
    if (!db) {
      const list = this.readFallback<ProjectRecord>('xo_fallback_projects').filter((p) => p.id !== id);
      this.writeFallback('xo_fallback_projects', list);
      return;
    }

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  public async listPrivateAssets(): Promise<AssetRecord[]> {
    const db = await this.openDB();
    if (!db) return this.readFallback<AssetRecord>('xo_fallback_assets');

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_ASSETS, 'readonly');
      const req = tx.objectStore(STORE_ASSETS).getAll();
      req.onsuccess = () => {
        const list = (req.result as AssetRecord[]) ?? [];
        resolve(list.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => resolve([]);
    });
  }

  public async savePrivateAsset(asset: AssetRecord): Promise<void> {
    const record: AssetRecord = { ...asset, visibility: 'private' };
    const db = await this.openDB();
    if (!db) {
      const list = this.readFallback<AssetRecord>('xo_fallback_assets').filter((a) => a.id !== record.id);
      list.unshift(record);
      this.writeFallback('xo_fallback_assets', list);
      return;
    }

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_ASSETS, 'readwrite');
      tx.objectStore(STORE_ASSETS).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  public async deletePrivateAsset(id: string): Promise<void> {
    const db = await this.openDB();
    if (!db) {
      const list = this.readFallback<AssetRecord>('xo_fallback_assets').filter((a) => a.id !== id);
      this.writeFallback('xo_fallback_assets', list);
      return;
    }

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_ASSETS, 'readwrite');
      tx.objectStore(STORE_ASSETS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  private readFallback<T>(key: string): T[] {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }

  private writeFallback<T>(key: string, items: T[]): void {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      // ignore
    }
  }
}

export const localVault = new LocalVault();
