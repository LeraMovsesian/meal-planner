export type PriceRow = { packageId: number; storeId: number | null; priceSom: number; updatedAt: Date };
export type StoreRef = { id: number; code: string; priceMultiplier: number };
export type ResolvedPrice = { priceSom: number; source: 'store' | 'base' };

export function resolvePrice(packageId: number, store: StoreRef, rows: PriceRow[]): ResolvedPrice | null {
  const own = rows.find((r) => r.packageId === packageId && r.storeId === store.id);
  if (own) return { priceSom: own.priceSom, source: 'store' };
  const base = rows.find((r) => r.packageId === packageId && r.storeId === null);
  if (base) return { priceSom: Math.round(base.priceSom * store.priceMultiplier), source: 'base' };
  return null;
}

export function cheapestOffer(
  packageId: number,
  stores: StoreRef[],
  rows: PriceRow[],
): { store: StoreRef; priceSom: number; source: 'store' | 'base' } | null {
  let best: { store: StoreRef; priceSom: number; source: 'store' | 'base' } | null = null;
  for (const store of stores) {
    const p = resolvePrice(packageId, store, rows);
    if (p && (best === null || p.priceSom < best.priceSom)) best = { store, ...p };
  }
  return best;
}

const STALE_MS = 30 * 24 * 60 * 60 * 1000;

export function isStale(updatedAt: Date, now: Date): boolean {
  return now.getTime() - updatedAt.getTime() > STALE_MS;
}
