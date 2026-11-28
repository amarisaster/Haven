import { describe, expect, it } from 'vitest';
import {
  companionWallpaperKey,
  createWallpaperRepository,
  wallpaperChecksum,
  wallpaperMigrationKey,
  type WallpaperKeyValueStore,
} from '../lib/wallpaper-store';
import {
  APPEARANCE_METADATA_KEY,
  createAppearanceMetadataStore,
  type AppearanceMetadataStorage,
} from '../lib/appearance-store';
import { deleteThreadPreservingCompanionWallpaper } from '../lib/thread-actions';

class MemoryWallpaperStore implements WallpaperKeyValueStore {
  readonly values = new Map<string, string>();

  async get(key: string): Promise<string> {
    return this.values.get(key) || '';
  }

  async set(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.values.delete(key);
  }
}

class MemoryLocalStorage implements AppearanceMetadataStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('wallpaper repository', () => {
  it('uses one canonical companion key for CRUD', async () => {
    const storage = new MemoryWallpaperStore();
    const repository = createWallpaperRepository(storage);

    expect(companionWallpaperKey(7)).toBe('wp-companion-7');
    await repository.setForCompanion(7, 'data:image/png;base64,wallpaper');

    expect(storage.values.get('wp-companion-7')).toBe('data:image/png;base64,wallpaper');
    expect(await repository.getForCompanion(7)).toBe('data:image/png;base64,wallpaper');

    await repository.deleteForCompanion(7);
    expect(storage.values.has('wp-companion-7')).toBe(false);
    expect(await repository.getForCompanion(7)).toBe('');
  });

  it('prefers canonical IndexedDB content, then migrates the legacy preference with a checksum', async () => {
    const storage = new MemoryWallpaperStore();
    const legacy = { getItem: (key: string) => key === 'haven-wallpaper' ? 'legacy-wallpaper' : null };
    const repository = createWallpaperRepository(storage, legacy);

    storage.values.set(companionWallpaperKey(1), 'canonical-wallpaper');
    expect(await repository.getForCompanion(1)).toBe('canonical-wallpaper');

    expect(await repository.getForCompanion(2)).toBe('legacy-wallpaper');
    expect(storage.values.get(companionWallpaperKey(2))).toBe('legacy-wallpaper');
    expect(JSON.parse(storage.values.get(wallpaperMigrationKey(2)) || '{}')).toEqual({
      version: 1,
      source: 'legacy-preference',
      checksum: wallpaperChecksum('legacy-wallpaper'),
    });
  });

  it('does not restore a retained legacy alias after an intentional clear', async () => {
    const storage = new MemoryWallpaperStore();
    const legacy = { getItem: () => 'legacy-wallpaper' };
    const repository = createWallpaperRepository(storage, legacy);

    await repository.setForCompanion(3, 'new-wallpaper');
    await repository.deleteForCompanion(3);

    expect(await repository.getForCompanion(3)).toBe('');
    expect(legacy.getItem()).toBe('legacy-wallpaper');
  });
});

describe('appearance persistence boundary', () => {
  it('changes and resets theme metadata without mutating companion wallpaper', async () => {
    const wallpaperStorage = new MemoryWallpaperStore();
    const wallpaperRepository = createWallpaperRepository(wallpaperStorage);
    const metadataStorage = new MemoryLocalStorage();
    const appearanceStore = createAppearanceMetadataStore(metadataStorage);

    await wallpaperRepository.setForCompanion(9, 'private-wallpaper-bytes');
    appearanceStore.update({ activeThemeId: 'nocturne', activeThemeVersion: '1.0.0' });

    expect(appearanceStore.read()).toEqual({
      schemaVersion: 1,
      activeThemeId: 'nocturne',
      activeThemeVersion: '1.0.0',
    });
    expect(metadataStorage.values.has('haven-wallpaper')).toBe(false);
    expect(await wallpaperRepository.getForCompanion(9)).toBe('private-wallpaper-bytes');

    appearanceStore.reset();
    expect(metadataStorage.values.has(APPEARANCE_METADATA_KEY)).toBe(false);
    expect(await wallpaperRepository.getForCompanion(9)).toBe('private-wallpaper-bytes');
  });
});

describe('thread deletion persistence boundary', () => {
  it('deletes only the thread and preserves companion wallpaper', async () => {
    const wallpaperStorage = new MemoryWallpaperStore();
    const wallpaperRepository = createWallpaperRepository(wallpaperStorage);
    const deletedThreads: string[] = [];
    await wallpaperRepository.setForCompanion(11, 'companion-wallpaper');

    await deleteThreadPreservingCompanionWallpaper('thread-abc', async (threadId) => {
      deletedThreads.push(threadId);
    });

    expect(deletedThreads).toEqual(['thread-abc']);
    expect(await wallpaperRepository.getForCompanion(11)).toBe('companion-wallpaper');
  });
});
