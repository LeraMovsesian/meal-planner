import { DEPARTMENTS } from "@/db/enums";
import { csvLine } from "./csv";
import { PRICES_HEADER, type Catalog } from "./format";

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";

/** Canonical file set for a catalog: relative path -> content. Key order here is the format's key order. */
export function serializeCatalog(catalog: Catalog): Map<string, string> {
  const out = new Map<string, string>();

  const stores = [...catalog.stores]
    .sort((a, b) => a.sortOrder - b.sortOrder || cmp(a.code, b.code))
    .map((s) => ({ code: s.code, name: s.name, priceMultiplier: s.priceMultiplier, sortOrder: s.sortOrder, priceSource: s.priceSource, note: s.note }));
  out.set("stores.json", json(stores));

  for (const dep of DEPARTMENTS) {
    const items = catalog.products
      .filter((p) => p.department === dep)
      .sort((a, b) => cmp(a.name, b.name))
      .map((p) => ({
        name: p.name, unit: p.unit, kcal: p.kcal, protein: p.protein, fat: p.fat, carbs: p.carbs, fiber: p.fiber,
        gramsPerPiece: p.gramsPerPiece, edibleShare: p.edibleShare, origin: p.origin,
        allergens: p.allergens, dislikeTags: p.dislikeTags,
        containsPork: p.containsPork, containsAlcohol: p.containsAlcohol, pregnancyUnsafe: p.pregnancyUnsafe,
        isStaple: p.isStaple, nutritionSource: p.nutritionSource,
        packages: [...p.packages].sort((a, b) => a.amount - b.amount || cmp(a.label, b.label)).map((k) => ({ label: k.label, amount: k.amount, isLoose: k.isLoose, step: k.step })),
      }));
    if (items.length > 0) out.set(`products/${dep}.json`, json(items));
  }

  const rows = [...catalog.prices].sort((a, b) => cmp(a.product, b.product) || cmp(a.package, b.package) || cmp(a.store, b.store));
  out.set(
    "prices.csv",
    csvLine([...PRICES_HEADER]) + rows.map((r) => csvLine([r.product, r.package, r.store, String(r.priceSom), r.date, r.source])).join(""),
  );

  for (const r of [...catalog.recipes].sort((a, b) => cmp(a.slug, b.slug))) {
    out.set(
      `recipes/${r.slug}.json`,
      json({
        slug: r.slug, name: r.name, cuisine: r.cuisine, mealTypes: r.mealTypes, servings: r.servings,
        cookedYieldGrams: r.cookedYieldGrams, activeMinutes: r.activeMinutes, totalMinutes: r.totalMinutes,
        equipmentAll: r.equipmentAll, equipmentAny: r.equipmentAny, kidFriendly: r.kidFriendly, kidMinAge: r.kidMinAge,
        fridgeDays: r.fridgeDays, freezable: r.freezable, reheat: r.reheat, sourceUrl: r.sourceUrl, enabled: r.enabled,
        ingredients: r.ingredients.map((i) => ({
          product: i.product,
          grams: i.grams,
          ...(i.optional ? { optional: true } : {}),
          ...(i.note ? { note: i.note } : {}),
        })),
        steps: r.steps,
      }),
    );
  }
  return out;
}
