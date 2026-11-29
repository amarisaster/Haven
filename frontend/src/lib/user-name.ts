export const USER_NAME_STORAGE_KEY = 'haven-user-name';
export const LEGACY_HOME_NAME_STORAGE_KEY = 'haven-home-display-name';

export interface UserNameStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Keep one owner for the user's display name. Older home builds wrote a
 * second local-only key; migrate it once, then remove that alias so Settings
 * and the synced `user-name` preference remain canonical.
 */
export function readCanonicalUserName(storage: UserNameStorage = localStorage): string {
  const canonical = storage.getItem(USER_NAME_STORAGE_KEY)?.trim() || '';
  const legacy = storage.getItem(LEGACY_HOME_NAME_STORAGE_KEY)?.trim() || '';

  storage.removeItem(LEGACY_HOME_NAME_STORAGE_KEY);

  if (canonical) return canonical;
  if (!legacy) return '';

  storage.setItem(USER_NAME_STORAGE_KEY, legacy);
  return legacy;
}
