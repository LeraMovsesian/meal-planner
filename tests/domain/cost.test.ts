import { describe, it, expect } from 'vitest';
import { costPerServingSom, pricePerGram, cheapestPricePerGram } from '@/domain/cost';

describe('pricePerGram', () => {
  it('divides price by amount for g and ml', () => {
    expect(pricePerGram(750, 1000, 'g', null)).toBeCloseTo(0.75);
    expect(pricePerGram(45, 1000, 'ml', null)).toBeCloseTo(0.045);
  });
  it('uses amount × gramsPerPiece for pcs', () => {
    expect(pricePerGram(140, 10, 'pcs', 55)).toBeCloseTo(140 / 550);
  });
  it('returns null for pcs without gramsPerPiece', () => {
    expect(pricePerGram(140, 10, 'pcs', null)).toBeNull();
  });
});

describe('cheapestPricePerGram', () => {
  it('takes the minimum over packages with a price', () => {
    const packages = [
      { priceSom: 800, amount: 1000 },
      { priceSom: 300, amount: 500 },
      { priceSom: null, amount: 250 },
    ];
    expect(cheapestPricePerGram(packages, 'g', null)).toBeCloseTo(0.6);
  });
  it('returns null when no package has a price', () => {
    expect(cheapestPricePerGram([{ priceSom: null, amount: 1000 }], 'g', null)).toBeNull();
    expect(cheapestPricePerGram([], 'g', null)).toBeNull();
  });
});

describe('costPerServingSom', () => {
  it('sums required ingredients and rounds to whole som', () => {
    const ings = [
      { gramsPerServing: 200, edibleShare: 1, optional: false, basePricePerGram: 0.75 },
      { gramsPerServing: 50, edibleShare: 0.85, optional: false, basePricePerGram: 0.045 },
    ];
    expect(costPerServingSom(ings)).toBe(153);
  });
  it('prices eggs by piece', () => {
    const egg = { gramsPerServing: 110, edibleShare: 1, optional: false, basePricePerGram: pricePerGram(140, 10, 'pcs', 55) };
    expect(costPerServingSom([egg])).toBe(28);
  });
  it('returns null when a required ingredient has no price', () => {
    const ings = [
      { gramsPerServing: 200, edibleShare: 1, optional: false, basePricePerGram: 0.75 },
      { gramsPerServing: 10, edibleShare: 1, optional: false, basePricePerGram: null },
    ];
    expect(costPerServingSom(ings)).toBeNull();
  });
  it('ignores an optional ingredient without a price', () => {
    const ings = [
      { gramsPerServing: 200, edibleShare: 1, optional: false, basePricePerGram: 0.75 },
      { gramsPerServing: 10, edibleShare: 1, optional: true, basePricePerGram: null },
    ];
    expect(costPerServingSom(ings)).toBe(150);
  });
});
