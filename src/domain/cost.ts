export type Unit = 'g' | 'ml' | 'pcs';

export type CostIngredient = {
  gramsPerServing: number;
  edibleShare: number;
  optional: boolean;
  basePricePerGram: number | null;
};

export function pricePerGram(priceSom: number, packageAmount: number, unit: Unit, gramsPerPiece: number | null): number | null {
  if (unit === 'pcs') {
    if (gramsPerPiece === null) return null;
    return priceSom / (packageAmount * gramsPerPiece);
  }
  return priceSom / packageAmount;
}

export function cheapestPricePerGram(
  packages: { priceSom: number | null; amount: number }[],
  unit: Unit,
  gramsPerPiece: number | null,
): number | null {
  let best: number | null = null;
  for (const pkg of packages) {
    if (pkg.priceSom === null) continue;
    const p = pricePerGram(pkg.priceSom, pkg.amount, unit, gramsPerPiece);
    if (p !== null && (best === null || p < best)) best = p;
  }
  return best;
}

export function costPerServingSom(ings: CostIngredient[]): number | null {
  let sum = 0;
  for (const ing of ings) {
    if (ing.optional) continue;
    if (ing.basePricePerGram === null) return null;
    sum += (ing.gramsPerServing / ing.edibleShare) * ing.basePricePerGram;
  }
  return Math.round(sum);
}
