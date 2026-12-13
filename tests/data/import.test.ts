import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { packages, prices, products, recipes, stores } from "@/db/schema";
import { saveProduct } from "@/db/queries/products";
import { listRecipes } from "@/db/queries/recipes";
import { loadDataDir } from "@/data/load";
import { importCatalog } from "@/data/import";
import * as pricesModule from "@/db/queries/prices";
import { closeTestDb, resetTestDb, setupTestDb } from "../db/helpers";

vi.mock("@/db/queries/prices", async (orig) => {
  const mod = await orig<typeof import("@/db/queries/prices")>();
  return { ...mod, setPrice: vi.fn(mod.setPrice) };
});

const fx = (n: string) => path.join(__dirname, "..", "fixtures", n);
let db: Db;

beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

const ZERO = { stores: 0, products: 0, packages: 0, prices: 0, recipes: 0 };

async function counts() {
  return {
    stores: (await db.select().from(stores)).length,
    products: (await db.select().from(products)).length,
    packages: (await db.select().from(packages)).length,
    prices: (await db.select().from(prices)).length,
    recipes: (await db.select().from(recipes)).length,
  };
}

describe("importCatalog", () => {
  it("imports data-ok into an empty database", async () => {
    const r = await importCatalog(db, await loadDataDir(fx("data-ok")));
    expect(r.created).toEqual({ stores: 2, products: 3, packages: 4, prices: 4, recipes: 1 });
    expect(r.updated).toEqual(ZERO);
    expect(r.recipeErrors).toEqual([]);
    expect(r.onlyInDb).toEqual({ products: [], recipes: [] });
    const [azia] = await db.select().from(stores).where(eq(stores.code, "azia"));
    expect(azia).toMatchObject({ priceSource: "multiplier", note: "цены оценочные", priceMultiplier: 0.95 });
    const [rec] = await db.select().from(recipes);
    expect(rec.slug).toBe("omlet");
    const pr = await db.select().from(prices);
    expect(pr.every((p) => p.updatedAt.toISOString().startsWith("2026-12-0") && p.updatedAt.toISOString().includes("T00:00:00"))).toBe(true);
    expect(pr.map((p) => p.source).sort()).toEqual(["estimate", "estimate", "globus-online", "glovo"]);
  });

  it("re-import changes nothing", async () => {
    const c = await loadDataDir(fx("data-ok"));
    await importCatalog(db, c);
    const r = await importCatalog(db, c);
    expect(r.created).toEqual(ZERO);
    expect(r.updated).toEqual(ZERO);
    expect(r.unchanged).toEqual({ stores: 2, products: 3, packages: 4, prices: 4, recipes: 1 });
  });

  it("applies changes and recomputes recipe nutrition", async () => {
    await importCatalog(db, await loadDataDir(fx("data-ok")));
    const before = (await listRecipes(db))[0].kcal;
    const r = await importCatalog(db, await loadDataDir(fx("data-ok-changed")));
    expect(r.updated.products).toBe(1);
    expect(r.updated.prices).toBe(1);
    expect(r.updated.recipes).toBe(0);
    expect(r.created).toEqual(ZERO);
    expect((await listRecipes(db))[0].kcal).not.toBe(before);
  });

  it("reports manual products/recipes missing from files and keeps them", async () => {
    await saveProduct(db, {
      name: "Ручной продукт", department: "grocery", unit: "g", kcal: 1, protein: 1, fat: 1, carbs: 1, fiber: 0,
      gramsPerPiece: null, edibleShare: 1, origin: "plant", allergens: [], dislikeTags: [],
      containsPork: false, containsAlcohol: false, pregnancyUnsafe: false, isStaple: false, nutritionSource: "x",
    });
    const r = await importCatalog(db, await loadDataDir(fx("data-ok")));
    expect(r.onlyInDb.products).toEqual(["Ручной продукт"]);
    expect((await counts()).products).toBe(4);
  });

  it("adopts a slug-less recipe with the same name", async () => {
    const c = await loadDataDir(fx("data-ok"));
    await importCatalog(db, c);
    await db.update(recipes).set({ slug: null });
    const r = await importCatalog(db, c);
    expect(r.created.recipes).toBe(0);
    expect(r.updated.recipes).toBe(1);
    expect((await db.select().from(recipes))[0].slug).toBe("omlet");
  });

  it("reports recipe errors for a product with null kcal but still imports", async () => {
    const c = await loadDataDir(fx("data-ok"));
    const egg = c.products.find((p) => p.name === "Яйца куриные")!;
    (egg as { kcal: number | null }).kcal = null;
    const r = await importCatalog(db, c);
    expect(r.recipeErrors).toHaveLength(1);
    expect(r.recipeErrors[0].slug).toBe("omlet");
    expect(r.recipeErrors[0].errors.length).toBeGreaterThan(0);
    expect((await counts()).recipes).toBe(1);
  });

  it("rolls everything back when it fails midway", async () => {
    let n = 0;
    const real = (await vi.importActual<typeof import("@/db/queries/prices")>("@/db/queries/prices")).setPrice;
    vi.mocked(pricesModule.setPrice).mockImplementation(async (d, input) => {
      if (++n === 2) throw new Error("boom");
      return real(d, input);
    });
    try {
      await expect(importCatalog(db, await loadDataDir(fx("data-ok")))).rejects.toThrow("boom");
    } finally {
      vi.mocked(pricesModule.setPrice).mockImplementation(real);
    }
    expect(await counts()).toEqual(ZERO);
  });
});
