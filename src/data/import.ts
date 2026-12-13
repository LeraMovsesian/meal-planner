import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { packages, prices, products, recipeIngredients, recipes, recipeSteps, stores } from "@/db/schema";
import { savePackage, saveProduct } from "@/db/queries/products";
import { setPrice } from "@/db/queries/prices";
import { recheckRecipes, saveRecipe } from "@/db/queries/recipes";
import { upsertStore } from "@/db/queries/stores";
import type { Catalog } from "./format";

export type Counts = { stores: number; products: number; packages: number; prices: number; recipes: number };
export type ImportReport = {
  created: Counts;
  updated: Counts;
  unchanged: Counts;
  onlyInDb: { products: string[]; recipes: string[] };
  recipeErrors: { slug: string; errors: string[] }[];
};

const zero = (): Counts => ({ stores: 0, products: 0, packages: 0, prices: 0, recipes: 0 });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Writes the catalog into the database in one transaction (any error rolls everything back).
 * Files are the source of truth: rows found by natural key are updated; rows missing from the
 * files are kept and listed in `onlyInDb`.
 */
export async function importCatalog(db: Db, catalog: Catalog): Promise<ImportReport> {
  const report: ImportReport = { created: zero(), updated: zero(), unchanged: zero(), onlyInDb: { products: [], recipes: [] }, recipeErrors: [] };
  const tally = (kind: keyof Counts, status: "created" | "updated" | "unchanged") => { report[status][kind]++; };

  await db.transaction(async (txRaw) => {
    const tx = txRaw as unknown as Db;

    // stores (by code)
    const storeByCode = new Map((await tx.select().from(stores)).map((s) => [s.code, s]));
    const storeId = new Map<string, number>();
    for (const s of catalog.stores) {
      const cur = storeByCode.get(s.code);
      if (!cur) {
        storeId.set(s.code, (await upsertStore(tx, { ...s, active: true })).id);
        tally("stores", "created");
        continue;
      }
      storeId.set(s.code, cur.id);
      if (cur.name === s.name && cur.priceMultiplier === s.priceMultiplier && cur.sortOrder === s.sortOrder
        && cur.priceSource === s.priceSource && cur.note === s.note) {
        tally("stores", "unchanged");
      } else {
        await upsertStore(tx, { ...s, id: cur.id, active: cur.active });
        tally("stores", "updated");
      }
    }

    // products (by name) and packages (by product + label)
    const productByName = new Map((await tx.select().from(products)).map((p) => [p.name, p]));
    const productId = new Map<string, number>();
    const packageId = new Map<string, number>();
    const pkgKey = (name: string, label: string) => JSON.stringify([name, label]);
    for (const { packages: pkgs, ...p } of catalog.products) {
      const cur = productByName.get(p.name);
      let id: number;
      if (!cur) {
        id = await saveProduct(tx, p);
        tally("products", "created");
      } else {
        id = cur.id;
        const keys = Object.keys(p) as (keyof typeof p)[];
        if (keys.every((k) => same(cur[k], p[k]))) tally("products", "unchanged");
        else { await saveProduct(tx, { ...p, id }); tally("products", "updated"); }
      }
      productId.set(p.name, id);
      const curPkgs = new Map((await tx.select().from(packages).where(eq(packages.productId, id))).map((k) => [k.label, k]));
      for (const k of pkgs) {
        const c = curPkgs.get(k.label);
        if (!c) {
          packageId.set(pkgKey(p.name, k.label), await savePackage(tx, { ...k, productId: id }));
          tally("packages", "created");
          continue;
        }
        packageId.set(pkgKey(p.name, k.label), c.id);
        if (c.amount === k.amount && c.isLoose === k.isLoose && c.step === k.step) tally("packages", "unchanged");
        else { await savePackage(tx, { ...k, id: c.id, productId: id }); tally("packages", "updated"); }
      }
    }
    const fileNames = new Set(catalog.products.map((p) => p.name));
    report.onlyInDb.products = [...productByName.keys()].filter((n) => !fileNames.has(n)).sort((a, b) => a.localeCompare(b, "ru"));

    // prices (by package + store); the CSV date becomes updated_at (midnight UTC)
    const curPrices = new Map<string, typeof prices.$inferSelect>();
    for (const r of await tx.select().from(prices)) curPrices.set(JSON.stringify([r.packageId, r.storeId]), r);
    for (const row of catalog.prices) {
      const pid = packageId.get(pkgKey(row.product, row.package))!;
      const sid = row.store === "" ? null : storeId.get(row.store)!;
      const updatedAt = new Date(`${row.date}T00:00:00.000Z`);
      const cur = curPrices.get(JSON.stringify([pid, sid]));
      if (cur && cur.priceSom === row.priceSom && cur.source === row.source && cur.updatedAt.getTime() === updatedAt.getTime()) {
        tally("prices", "unchanged");
        continue;
      }
      await setPrice(tx, { packageId: pid, storeId: sid, priceSom: row.priceSom, source: row.source, updatedAt });
      tally("prices", cur ? "updated" : "created");
    }

    // recipes (by slug; a slug-less recipe with the same name adopts the file's slug)
    const allRecipes = await tx.select().from(recipes).orderBy(asc(recipes.id));
    const bySlug = new Map(allRecipes.filter((r) => r.slug).map((r) => [r.slug as string, r]));
    const slugless = new Map<string, typeof recipes.$inferSelect>();
    for (const r of allRecipes) if (!r.slug && !slugless.has(r.name)) slugless.set(r.name, r);
    const fileSlugs = new Set(catalog.recipes.map((r) => r.slug));
    for (const r of catalog.recipes) {
      const cur = bySlug.get(r.slug) ?? slugless.get(r.name);
      const { ingredients, steps, ...scalars } = r;
      const input = {
        ...scalars,
        photoUrl: null,
        ingredients: ingredients.map((i) => ({ productId: productId.get(i.product)!, gramsPerServing: i.grams, optional: i.optional ?? false, note: i.note ?? "" })),
        steps,
      };
      if (!cur) {
        await saveRecipe(tx, input);
        tally("recipes", "created");
        continue;
      }
      slugless.delete(cur.name);
      const curIngs = (await tx.select().from(recipeIngredients).where(eq(recipeIngredients.recipeId, cur.id))
        .orderBy(asc(recipeIngredients.sortOrder), asc(recipeIngredients.id)))
        .map((i) => ({ productId: i.productId, gramsPerServing: i.gramsPerServing, optional: i.optional, note: i.note }));
      const curSteps = (await tx.select().from(recipeSteps).where(eq(recipeSteps.recipeId, cur.id)).orderBy(asc(recipeSteps.position))).map((s) => s.text);
      const { ingredients: newIngs, steps: newSteps, ...newScalars } = input;
      const scalarKeys = Object.keys(newScalars) as (keyof typeof newScalars)[];
      if (scalarKeys.every((k) => same(cur[k], newScalars[k])) && same(curIngs, newIngs) && same(curSteps, newSteps)) {
        tally("recipes", "unchanged");
      } else {
        await saveRecipe(tx, { ...input, id: cur.id });
        tally("recipes", "updated");
      }
    }
    report.onlyInDb.recipes = allRecipes.filter((r) => !r.slug || !fileSlugs.has(r.slug)).filter((r) => !(r.slug === null && catalog.recipes.some((f) => f.name === r.name)))
      .map((r) => r.slug ?? r.name).sort((a, b) => a.localeCompare(b));

    // product changes affect every recipe that uses them
    await recheckRecipes(tx);
    for (const row of await tx.select({ slug: recipes.slug, status: recipes.checkStatus, errors: recipes.checkErrors }).from(recipes)) {
      if (row.slug && fileSlugs.has(row.slug) && row.status === "errors") report.recipeErrors.push({ slug: row.slug, errors: row.errors });
    }
    report.recipeErrors.sort((a, b) => a.slug.localeCompare(b.slug));
  });
  return report;
}
