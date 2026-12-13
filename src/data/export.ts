import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { packages, prices, products, recipeIngredients, recipes, recipeSteps, stores } from "@/db/schema";
import { slugify } from "@/lib/slug";
import { DEPARTMENTS } from "@/db/enums";
import { PRICE_SOURCES, type Catalog, type PriceRow } from "./format";
import { serializeCatalog } from "./serialize";


/** Reads the database and returns canonical files: relative path -> content. Gives slug-less recipes a slug (saved in the database). */
export async function exportCatalog(db: Db): Promise<Map<string, string>> {
  const problems: string[] = [];
  const catalog: Catalog = { stores: [], products: [], prices: [], recipes: [] };

  const storeRows = await db.select().from(stores);
  const storeCode = new Map(storeRows.map((s) => [s.id, s.code]));
  catalog.stores = storeRows.map((s) => ({
    code: s.code, name: s.name, priceMultiplier: s.priceMultiplier, sortOrder: s.sortOrder,
    priceSource: s.priceSource as Catalog["stores"][number]["priceSource"], note: s.note,
  }));

  const pkgRows = await db.select().from(packages).orderBy(asc(packages.id));
  const pkgsByProduct = new Map<number, typeof pkgRows>();
  for (const k of pkgRows) pkgsByProduct.set(k.productId, [...(pkgsByProduct.get(k.productId) ?? []), k]);
  const productName = new Map<number, string>();
  for (const p of await db.select().from(products)) {
    productName.set(p.id, p.name);
    const nums = { kcal: p.kcal, protein: p.protein, fat: p.fat, carbs: p.carbs, fiber: p.fiber };
    for (const [k, v] of Object.entries(nums)) if (v === null) problems.push(`продукт «${p.name}»: не задано поле ${k}`);
    catalog.products.push({
      name: p.name, department: p.department, unit: p.unit,
      kcal: p.kcal ?? 0, protein: p.protein ?? 0, fat: p.fat ?? 0, carbs: p.carbs ?? 0, fiber: p.fiber ?? 0,
      gramsPerPiece: p.gramsPerPiece, edibleShare: p.edibleShare, origin: p.origin,
      allergens: p.allergens as never, dislikeTags: p.dislikeTags as never,
      containsPork: p.containsPork, containsAlcohol: p.containsAlcohol, pregnancyUnsafe: p.pregnancyUnsafe,
      isStaple: p.isStaple, nutritionSource: p.nutritionSource,
      packages: (pkgsByProduct.get(p.id) ?? []).map((k) => ({ label: k.label, amount: k.amount, isLoose: k.isLoose, step: k.step })),
    });
  }
  const pkgInfo = new Map(pkgRows.map((k) => [k.id, k]));

  for (const r of await db.select().from(prices)) {
    const k = pkgInfo.get(r.packageId)!;
    const name = productName.get(k.productId)!;
    if (!(PRICE_SOURCES as readonly string[]).includes(r.source)) {
      problems.push(`цена «${name}» / «${k.label}»: источник «${r.source}» не из списка ${PRICE_SOURCES.join(", ")}`);
      continue;
    }
    const row: PriceRow = {
      product: name, package: k.label, store: r.storeId === null ? "" : storeCode.get(r.storeId)!,
      priceSom: r.priceSom, date: r.updatedAt.toISOString().slice(0, 10), source: r.source as PriceRow["source"],
    };
    catalog.prices.push(row);
  }

  // slugs: give slug-less recipes slugify(name), unique among all slugs
  const recipeRows = await db.select().from(recipes).orderBy(asc(recipes.id));
  const used = new Set(recipeRows.map((r) => r.slug).filter((s): s is string => !!s));
  const slugOf = new Map<number, string>();
  for (const r of recipeRows) {
    if (r.slug) { slugOf.set(r.id, r.slug); continue; }
    const base = slugify(r.name) || "recipe";
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    await db.update(recipes).set({ slug }).where(eq(recipes.id, r.id));
    slugOf.set(r.id, slug);
  }
  const ings = await db.select().from(recipeIngredients).orderBy(asc(recipeIngredients.sortOrder), asc(recipeIngredients.id));
  const steps = await db.select().from(recipeSteps).orderBy(asc(recipeSteps.position));
  for (const r of recipeRows) {
    catalog.recipes.push({
      slug: slugOf.get(r.id)!, name: r.name, cuisine: r.cuisine as never, mealTypes: r.mealTypes as never, servings: r.servings,
      cookedYieldGrams: r.cookedYieldGrams, activeMinutes: r.activeMinutes, totalMinutes: r.totalMinutes,
      equipmentAll: r.equipmentAll as never, equipmentAny: r.equipmentAny as never, kidFriendly: r.kidFriendly, kidMinAge: r.kidMinAge,
      fridgeDays: r.fridgeDays, freezable: r.freezable, reheat: r.reheat, sourceUrl: r.sourceUrl, enabled: r.enabled,
      ingredients: ings.filter((i) => i.recipeId === r.id).map((i) => ({
        product: productName.get(i.productId)!, grams: i.gramsPerServing,
        ...(i.optional ? { optional: true as const } : {}), ...(i.note ? { note: i.note } : {}),
      })),
      steps: steps.filter((s) => s.recipeId === r.id).map((s) => s.text),
    });
  }

  if (problems.length) throw new Error(`Экспорт невозможен, данные в базе не подходят для файлов:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  return serializeCatalog(catalog);
}

/** Writes files under `dir`; deletes stale files only in `<dir>/recipes/` and `<dir>/products/` (department files without products). */
export async function writeExport(dir: string, files: Map<string, string>): Promise<{ written: number; removed: string[] }> {
  for (const [rel, content] of files) {
    const target = path.join(dir, rel);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, content, "utf8");
  }
  const removed: string[] = [];
  const sweep = async (sub: string, keep: (file: string) => boolean) => {
    let names: string[];
    try { names = await readdir(path.join(dir, sub)); } catch { return; }
    for (const f of names) {
      if (!f.endsWith(".json") || files.has(`${sub}/${f}`) || !keep(f)) continue;
      await rm(path.join(dir, sub, f));
      removed.push(`${sub}/${f}`);
    }
  };
  await sweep("recipes", () => true);
  await sweep("products", (f) => (DEPARTMENTS as readonly string[]).includes(f.replace(/\.json$/, "")));
  return { written: files.size, removed };
}
