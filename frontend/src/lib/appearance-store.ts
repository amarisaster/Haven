/**
 * Small, typed appearance metadata store.
 *
 * This adapter intentionally has no wallpaper field or wallpaper dependency.
 * Theme selection/reset code can replace this record without reading, writing,
 * or clearing companion wallpaper bytes.
 */

export const APPEARANCE_METADATA_KEY = 'haven-appearance-metadata-v1';

export interface AppearanceMetadata {
  schemaVersion: 1;
  activeThemeId: string;
  activeThemeVersion?: string;
}

export interface AppearanceMetadataStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AppearanceMetadataStore {
  read(): AppearanceMetadata;
  write(metadata: AppearanceMetadata): void;
  update(changes: Partial<Omit<AppearanceMetadata, 'schemaVersion'>>): AppearanceMetadata;
  reset(): void;
}

export const DEFAULT_APPEARANCE_METADATA: AppearanceMetadata = {
  schemaVersion: 1,
  activeThemeId: 'haven-classic',
};

function browserStorage(): AppearanceMetadataStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage;
}

function normalize(value: unknown): AppearanceMetadata {
  if (!value || typeof value !== 'object') return { ...DEFAULT_APPEARANCE_METADATA };
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== 1 || typeof candidate.activeThemeId !== 'string' || !candidate.activeThemeId.trim()) {
    return { ...DEFAULT_APPEARANCE_METADATA };
  }
  return {
    schemaVersion: 1,
    activeThemeId: candidate.activeThemeId,
    ...(typeof candidate.activeThemeVersion === 'string' && candidate.activeThemeVersion
      ? { activeThemeVersion: candidate.activeThemeVersion }
      : {}),
  };
}

export function createAppearanceMetadataStore(
  storage: AppearanceMetadataStorage | undefined = browserStorage(),
): AppearanceMetadataStore {
  return {
    read() {
      if (!storage) return { ...DEFAULT_APPEARANCE_METADATA };
      try {
        const raw = storage.getItem(APPEARANCE_METADATA_KEY);
        return raw ? normalize(JSON.parse(raw)) : { ...DEFAULT_APPEARANCE_METADATA };
      } catch {
        return { ...DEFAULT_APPEARANCE_METADATA };
      }
    },

    write(metadata) {
      storage?.setItem(APPEARANCE_METADATA_KEY, JSON.stringify(normalize(metadata)));
    },

    update(changes) {
      const next = normalize({ ...this.read(), ...changes, schemaVersion: 1 });
      this.write(next);
      return next;
    },

    reset() {
      storage?.removeItem(APPEARANCE_METADATA_KEY);
    },
  };
}

export const appearanceMetadataStore = createAppearanceMetadataStore();
