import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { packages, prices, products, recipes, stores } from "@/db/schema";
import { setPrice } from "@/db/queries/prices";
import { seedAll } from "../../scripts/seed-lib";
import { closeTestDb, resetTestDb, setupTestDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

describe("seed is create-only", () => {
  it("a second run does not change edited stores, disabled recipes, base prices or product timestamps", async () => {
    await seedAll(db);
    const [beef] = await db.select().from(products).where(eq(products.name, "Говядина (мякоть)"));
    const [beefPkg] = await db.select().from(packages).where(eq(packages.productId, beef.id));
    const touched = new Date("2020-01-01T00:00:00Z");
    await db.update(products).set({ updatedAt: touched, kcal: 1 }).where(eq(products.id, beef.id));
    await db.update(stores).set({ name: "Глобус (правка)", active: false, sortOrder: 99 }).where(eq(stores.code, "globus"));
    await db.update(recipes).set({ enabled: false }).where(eq(recipes.name, "Плов с говядиной"));
    await setPrice(db, { packageId: beefPkg.id, storeId: null, priceSom: 999 });

    await seedAll(db);

    const [globus] = await db.select().from(stores).where(eq(stores.code, "globus"));
    expect(globus).toMatchObject({ name: "Глобус (правка)", active: false, sortOrder: 99 });
    const [plov] = await db.select().from(recipes).where(eq(recipes.name, "Плов с говядиной"));
    expect(plov.enabled).toBe(false);
    const [base] = await db.select().from(prices).where(and(eq(prices.packageId, beefPkg.id), isNull(prices.storeId)));
    expect(base.priceSom).toBe(999);
    const [beefAfter] = await db.select().from(products).where(eq(products.id, beef.id));
    expect(beefAfter.updatedAt.getTime()).toBe(touched.getTime());
    expect(beefAfter.kcal).toBe(1);
    expect(await db.select().from(stores)).toHaveLength(6);
    expect(await db.select().from(products)).toHaveLength(12);
    expect(await db.select().from(recipes)).toHaveLength(2);
  });

  it("sets a base price only when the package has none", async () => {
    await seedAll(db);
    const [salt] = await db.select().from(products).where(eq(products.name, "Соль"));
    const [pkg] = await db.select().from(packages).where(eq(packages.productId, salt.id));
    await setPrice(db, { packageId: pkg.id, storeId: null, priceSom: null });
    await seedAll(db);
    const [base] = await db.select().from(prices).where(and(eq(prices.packageId, pkg.id), isNull(prices.storeId)));
    expect(base.priceSom).toBe(30);
  });
});
