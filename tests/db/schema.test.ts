import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { packages, prices, products, recipeIngredients, recipes, stores } from "@/db/schema";
import { closeTestDb, resetTestDb, setupTestDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

async function seedPackage() {
  const [store] = await db.insert(stores).values({ code: "globus", name: "Глобус", sortOrder: 1 }).returning();
  const [product] = await db.insert(products).values({ name: "Гречка", department: "grocery", unit: "g", origin: "plant" }).returning();
  const [pkg] = await db.insert(packages).values({ productId: product.id, label: "пачка 900 г", amount: 900 }).returning();
  return { store, product, pkg };
}

describe("catalog schema", () => {
  it("inserts store, product, package and base+store prices", async () => {
    const { store, pkg, product } = await seedPackage();
    await db.insert(prices).values([
      { packageId: pkg.id, storeId: null, priceSom: 120 },
      { packageId: pkg.id, storeId: store.id, priceSom: 135 },
    ]);
    const rows = await db.select().from(prices).where(eq(prices.packageId, pkg.id)).orderBy(prices.id);
    expect(rows).toHaveLength(2);
    expect(rows[0].storeId).toBeNull();
    expect(rows[0].priceSom).toBe(120);
    expect(typeof rows[1].priceSom).toBe("number");
    expect(rows[1].priceSom).toBe(135);
    const [p] = await db.select().from(products).where(eq(products.id, product.id));
    expect(p.edibleShare).toBe(1);
    expect(p.allergens).toEqual([]);
    expect(p.kcal).toBeNull();
    const [s] = await db.select().from(stores).where(and(eq(stores.id, store.id)));
    expect(s.priceMultiplier).toBe(1);
    expect(s.active).toBe(true);
  });

  it("rejects second base price for same package", async () => {
    const { pkg } = await seedPackage();
    await db.insert(prices).values({ packageId: pkg.id, storeId: null, priceSom: 100 });
    await expect(
      db.insert(prices).values({ packageId: pkg.id, storeId: null, priceSom: 110 }),
    ).rejects.toThrow();
  });

  it("blocks deleting product used in recipe", async () => {
    const { product } = await seedPackage();
    const [recipe] = await db.insert(recipes).values({
      name: "Каша", cuisine: "kg", servings: 2, cookedYieldGrams: 500, activeMinutes: 10, totalMinutes: 30,
      kidFriendly: true, fridgeDays: 2, freezable: false, reheat: "", sourceUrl: "", checkStatus: "ok",
    }).returning();
    await db.insert(recipeIngredients).values({ recipeId: recipe.id, productId: product.id, gramsPerServing: 80, optional: false, note: "", sortOrder: 1 });
    await expect(db.delete(products).where(eq(products.id, product.id))).rejects.toThrow();
  });
});
