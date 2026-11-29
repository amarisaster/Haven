import { describe, expect, it } from 'vitest';
import {
  COMPANION_ORDER_STORAGE_KEY,
  loadCompanionOrder,
  moveCompanion,
  persistCompanionOrder,
  reconcileCompanionOrder,
  type CompanionOrderStorage,
} from '../lib/companion-order';

const companions = [{ id: 1 }, { id: 2 }, { id: 3 }];

class MemoryStorage implements CompanionOrderStorage {
  values = new Map<string, string>();
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('companion order persistence', () => {
  it('reconciles removals, additions, duplicates, invalid values, and unknown ids', () => {
    expect(reconcileCompanionOrder(companions, [3, 3, 99, '2', 1, 1.5]).map(({ id }) => id))
      .toEqual([3, 1, 2]);
  });

  it('moves only the requested companion into a bounded position', () => {
    expect(moveCompanion(companions, 1, 2).map(({ id }) => id)).toEqual([2, 3, 1]);
    expect(moveCompanion(companions, 3, -20).map(({ id }) => id)).toEqual([3, 1, 2]);
    expect(moveCompanion(companions, 1, -1)).toEqual(companions);
    expect(moveCompanion(companions, 3, 99)).toEqual(companions);
    expect(moveCompanion(companions, 99, 1)).toEqual(companions);
  });

  it('round-trips a versioned order independently of theme metadata', () => {
    const storage = new MemoryStorage();
    storage.values.set('haven-appearance-metadata-v1', '{"schemaVersion":1,"activeThemeId":"other"}');
    persistCompanionOrder([3, 1, 1, 2], storage);

    expect(loadCompanionOrder(companions, storage).map(({ id }) => id)).toEqual([3, 1, 2]);
    expect(storage.values.get('haven-appearance-metadata-v1')).toContain('other');
    expect(JSON.parse(storage.values.get(COMPANION_ORDER_STORAGE_KEY) ?? '{}')).toEqual({
      schemaVersion: 1,
      companionIds: [3, 1, 2],
    });
  });

  it('falls back safely for missing, malformed, or unsupported records', () => {
    const storage = new MemoryStorage();
    expect(loadCompanionOrder(companions, storage)).toEqual(companions);
    storage.values.set(COMPANION_ORDER_STORAGE_KEY, '{bad json');
    expect(loadCompanionOrder(companions, storage)).toEqual(companions);
    storage.values.set(COMPANION_ORDER_STORAGE_KEY, '{"schemaVersion":2,"companionIds":[3]}');
    expect(loadCompanionOrder(companions, storage)).toEqual(companions);
  });
});
