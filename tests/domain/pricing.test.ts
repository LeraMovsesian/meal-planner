import { describe, it, expect } from 'vitest';
import { resolvePrice, cheapestOffer, isStale, type PriceRow, type StoreRef } from '@/domain/pricing';

const d = new Date('2026-01-01T00:00:00Z');
const globus: StoreRef = { id: 1, code: 'globus', priceMultiplier: 1.08 };
const alma: StoreRef = { id: 2, code: 'alma', priceMultiplier: 1.0 };
const spar: StoreRef = { id: 3, code: 'spar', priceMultiplier: 1.0 };
const row = (storeId: number | null, priceSom: number, packageId = 10): PriceRow => ({ packageId, storeId, priceSom, updatedAt: d });

describe('resolvePrice', () => {
  it('uses store price when present', () => {
    expect(resolvePrice(10, globus, [row(null, 100), row(1, 120)])).toEqual({ priceSom: 120, source: 'store' });
  });
  it('falls back to base times multiplier', () => {
    expect(resolvePrice(10, globus, [row(null, 100)])).toEqual({ priceSom: 108, source: 'base' });
  });
  it('returns null when no store and no base price', () => {
    expect(resolvePrice(10, globus, [row(2, 90), row(null, 50, 99)])).toBeNull();
  });
});

describe('cheapestOffer', () => {
  it('picks min and ignores stores without price', () => {
    const rows = [row(1, 130), row(2, 110)];
    const r = cheapestOffer(10, [globus, alma, spar], rows);
    expect(r).toEqual({ store: alma, priceSom: 110, source: 'store' });
  });
  it('first store wins ties; null when nothing priced', () => {
    expect(cheapestOffer(10, [alma, spar], [row(null, 100)])?.store).toBe(alma);
    expect(cheapestOffer(10, [alma], [])).toBeNull();
  });
});

describe('isStale', () => {
  it('true at 31 days, false at 30', () => {
    const day = 24 * 3600 * 1000;
    const now = new Date('2026-03-01T00:00:00Z');
    expect(isStale(new Date(now.getTime() - 31 * day), now)).toBe(true);
    expect(isStale(new Date(now.getTime() - 30 * day), now)).toBe(false);
  });
});
