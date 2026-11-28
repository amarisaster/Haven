/**
 * Companion wallpaper persistence.
 *
 * Wallpaper bytes are deliberately independent from appearance/theme metadata.
 * The existing IndexedDB database and object store names are retained so
 * upgrades keep every already-uploaded image in place.
 */

const DB_NAME = 'nexus-wallpapers';
const STORE_NAME = 'wallpapers';
const DB_VERSION = 1;
const LEGACY_WALLPAPER_KEY = 'haven-wallpaper';
const MIGRATION_VERSION = 1;

export type CompanionWallpaperId = number | string;

export interface WallpaperKeyValueStore {
  get(key: string): Promise<string>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface WallpaperLegacyStorage {
  getItem(key: string): string | null;
}

export interface WallpaperRepository {
  getForCompanion(companionId: CompanionWallpaperId): Promise<string>;
  setForCompanion(companionId: CompanionWallpaperId, value: string): Promise<void>;
  deleteForCompanion(companionId: CompanionWallpaperId): Promise<void>;
}

export function companionWallpaperKey(companionId: CompanionWallpaperId): string {
  const normalized = String(companionId).trim();
  if (!normalized) throw new Error('A companion id is required for wallpaper storage');
  return `wp-companion-${normalized}`;
}

export function wallpaperMigrationKey(companionId: CompanionWallpaperId): string {
  return `migration-v${MIGRATION_VERSION}-${companionWallpaperKey(companionId)}`;
}

export function wallpaperChecksum(value: string): string {
  // FNV-1a is intentionally small and deterministic. This marker detects a
  // failed/truncated compatibility copy; it is not a security primitive.
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

class IndexedDbWallpaperStore implements WallpaperKeyValueStore {
  async get(key: string): Promise<string> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(key);
      let value = '';
      request.onsuccess = () => { value = typeof request.result === 'string' ? request.result : ''; };
      request.onerror = () => reject(request.error);
      transaction.oncomplete = () => { db.close(); resolve(value); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    });
  }

  async set(key: string, value: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(value, key);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    });
  }

  async delete(key: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(key);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); reject(transaction.error); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    });
  }
}

function browserLegacyStorage(): WallpaperLegacyStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage;
}

function migrationMarker(value: string, source: 'legacy-preference' | 'canonical-write'): string {
  return JSON.stringify({
    version: MIGRATION_VERSION,
    source,
    checksum: wallpaperChecksum(value),
  });
}

export function createWallpaperRepository(
  store: WallpaperKeyValueStore = new IndexedDbWallpaperStore(),
  legacyStorage: WallpaperLegacyStorage | undefined = browserLegacyStorage(),
): WallpaperRepository {
  const setForCompanion: WallpaperRepository['setForCompanion'] = async (companionId, value) => {
    const canonicalKey = companionWallpaperKey(companionId);
    const markerKey = wallpaperMigrationKey(companionId);
    try {
      if (value) await store.set(canonicalKey, value);
      else await store.delete(canonicalKey);
      const verified = await store.get(canonicalKey);
      if (verified === value) {
        await store.set(markerKey, migrationMarker(value, 'canonical-write'));
      }
    } catch {
      // Match the prior best-effort persistence behavior. The UI already
      // holds the selected value for the current session.
    }
  };

  return {
    async getForCompanion(companionId) {
      const canonicalKey = companionWallpaperKey(companionId);
      const markerKey = wallpaperMigrationKey(companionId);

      try {
        const canonical = await store.get(canonicalKey);
        if (canonical) return canonical;

        // A marker plus no canonical record represents an intentional clear.
        // It prevents the retained legacy alias from resurrecting old content.
        if (await store.get(markerKey)) return '';
      } catch {
        // IndexedDB may be unavailable in hardened/private browser contexts.
        // The legacy alias remains a read-only recovery path in that case.
      }

      // pullPreferences() maps the historical server preference `wallpaper`
      // into this local alias before the app renders. Canonical IndexedDB wins;
      // the alias is consulted only when no canonical decision exists.
      const legacy = legacyStorage?.getItem(LEGACY_WALLPAPER_KEY) || '';
      if (!legacy) return '';

      try {
        await store.set(canonicalKey, legacy);
        const verified = await store.get(canonicalKey);
        if (verified === legacy) {
          await store.set(markerKey, migrationMarker(verified, 'legacy-preference'));
          return verified;
        }
      } catch {
        // Returning the alias keeps the wallpaper visible even if migration is
        // temporarily unavailable. A later read will retry without data loss.
      }
      return legacy;
    },

    setForCompanion,

    async deleteForCompanion(companionId) {
      await setForCompanion(companionId, '');
    },
  };
}

export const wallpaperRepository: WallpaperRepository = createWallpaperRepository();
