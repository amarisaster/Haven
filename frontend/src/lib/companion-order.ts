export const COMPANION_ORDER_STORAGE_KEY = 'haven-ui-companion-order-v1';

const COMPANION_ORDER_SCHEMA_VERSION = 1;

export interface CompanionOrderStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface StoredCompanionOrder {
  schemaVersion: typeof COMPANION_ORDER_SCHEMA_VERSION;
  companionIds: number[];
}

function browserStorage(): CompanionOrderStorage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function reconcileCompanionOrder<T extends { id: number }>(
  companions: readonly T[],
  storedIds: readonly unknown[],
): T[] {
  const companionsById = new Map(companions.map((companion) => [companion.id, companion]));
  const seen = new Set<number>();
  const ordered: T[] = [];

  for (const value of storedIds) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || seen.has(value)) continue;
    const companion = companionsById.get(value);
    if (!companion) continue;
    seen.add(value);
    ordered.push(companion);
  }

  for (const companion of companions) {
    if (seen.has(companion.id)) continue;
    seen.add(companion.id);
    ordered.push(companion);
  }

  return ordered;
}

export function moveCompanion<T extends { id: number }>(
  companions: readonly T[],
  companionId: number,
  targetIndex: number,
): T[] {
  const currentIndex = companions.findIndex((companion) => companion.id === companionId);
  if (currentIndex < 0 || companions.length < 2) return [...companions];

  const normalizedTarget = Number.isFinite(targetIndex) ? Math.trunc(targetIndex) : currentIndex;
  const boundedTarget = Math.max(0, Math.min(normalizedTarget, companions.length - 1));
  if (currentIndex === boundedTarget) return [...companions];

  const next = [...companions];
  const [companion] = next.splice(currentIndex, 1);
  if (!companion) return [...companions];
  next.splice(boundedTarget, 0, companion);
  return next;
}

export function loadCompanionOrder<T extends { id: number }>(
  companions: readonly T[],
  storage: CompanionOrderStorage | undefined = browserStorage(),
): T[] {
  if (!storage) return [...companions];
  try {
    const raw = storage.getItem(COMPANION_ORDER_STORAGE_KEY);
    if (!raw) return [...companions];
    const parsed = JSON.parse(raw) as Partial<StoredCompanionOrder>;
    if (parsed.schemaVersion !== COMPANION_ORDER_SCHEMA_VERSION || !Array.isArray(parsed.companionIds)) {
      return [...companions];
    }
    return reconcileCompanionOrder(companions, parsed.companionIds);
  } catch {
    return [...companions];
  }
}

export function persistCompanionOrder(
  companionIds: readonly number[],
  storage: CompanionOrderStorage | undefined = browserStorage(),
): void {
  if (!storage) return;
  const payload: StoredCompanionOrder = {
    schemaVersion: COMPANION_ORDER_SCHEMA_VERSION,
    companionIds: [...new Set(companionIds.filter((id) => Number.isSafeInteger(id)))],
  };
  try {
    storage.setItem(COMPANION_ORDER_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // A blocked or full local store must not make the home screen unusable.
  }
}
