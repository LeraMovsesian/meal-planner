import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { recipeIngredients, recipes, prices } from "@/db/schema";
import { deleteProduct, getProduct, getProductFacts, saveProduct, savePackage, listProducts, type ProductInput } from "@/db/queries/products";
import { priceGrid, setPrice } from "@/db/queries/prices";
import { upsertStore } from "@/db/queries/stores";
import { eq } from "drizzle-orm";
import { closeTestDb, resetTestDb, setupTestDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

const product = (name: string): ProductInput => ({
  name, department: "grocery", unit: "g", kcal: 100, protein: 1, fat: 1, carbs: 1, fiber: null,
  gramsPerPiece: null, edibleShare: 1, origin: "plant", allergens: [], dislikeTags: [],
  containsPork: false, containsAlcohol: false, pregnancyUnsafe: false, isStaple: false, nutritionSource: "",
});
const pkg = (productId: number, label = "1 кг") => ({ productId, label, amount: 1000, isLoose: false, step: null });
const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);

async function addRecipe(name: string, productId: number) {
  const [r] = await db.insert(recipes).values({ name }).returning();
  await db.insert(recipeIngredients).values({ recipeId: r.id, productId, gramsPerServing: 50 });
}

describe("deleteProduct", () => {
  it("deleteProduct refuses when used in recipe and lists recipe names", async () => {
    const id = await saveProduct(db, product("Рис"));
    await addRecipe("Плов", id);
    await addRecipe("Ризотто", id);
    await addRecipe("Плов", id);
    const res = await deleteProduct(db, id);
    expect(res).toEqual({ ok: false, usedIn: ["Плов", "Ризотто"] });
    expect(await getProduct(db, id)).not.toBeNull();
  });

  it("deleteProduct removes unused product with its packages", async () => {
    const id = await saveProduct(db, product("Соль"));
    const pid = await savePackage(db, pkg(id));
    await setPrice(db, { packageId: pid, storeId: null, priceSom: 20 });
    expect(await deleteProduct(db, id)).toEqual({ ok: true });
    expect(await getProduct(db, id)).toBeNull();
    expect(await db.select().from(prices)).toHaveLength(0);
  });
});

describe("priceGrid", () => {
  it("priceGrid shows base-derived price and marks stale", async () => {
    const store = await upsertStore(db, { code: "alma", name: "Алма", priceMultiplier: 1.1, sortOrder: 1, active: true });
    await upsertStore(db, { code: "off", name: "Выкл", priceMultiplier: 1, sortOrder: 2, active: false });
    const id = await saveProduct(db, product("Рис"));
    const pid = await savePackage(db, pkg(id));
    await setPrice(db, { packageId: pid, storeId: null, priceSom: 100 });
    await db.update(prices).set({ updatedAt: daysAgo(40) }).where(eq(prices.packageId, pid));
    const grid = await priceGrid(db);
    expect(grid).toHaveLength(1);
    expect(grid[0].cells).toHaveLength(1);
    expect(grid[0].cells[0]).toMatchObject({ storeId: store.id, priceSom: 110, source: "base", stale: true });
    expect(grid[0].base).toMatchObject({ priceSom: 100, stale: true });
  });
});

describe("setPrice", () => {
  it("setPrice with null removes store price", async () => {
    const store = await upsertStore(db, { code: "alma", name: "Алма", priceMultiplier: 1, sortOrder: 1, active: true });
    const id = await saveProduct(db, product("Рис"));
    const pid = await savePackage(db, pkg(id));
    await setPrice(db, { packageId: pid, storeId: null, priceSom: 10 });
    await setPrice(db, { packageId: pid, storeId: null, priceSom: 20 });
    await setPrice(db, { packageId: pid, storeId: null, priceSom: null });
    await setPrice(db, { packageId: pid, storeId: store.id, priceSom: 90 });
    await setPrice(db, { packageId: pid, storeId: store.id, priceSom: 95 });
    expect(await db.select().from(prices)).toHaveLength(1);
    expect((await priceGrid(db))[0].cells[0]).toMatchObject({ priceSom: 95, source: "store", stale: false });
    await setPrice(db, { packageId: pid, storeId: store.id, priceSom: null });
    expect(await db.select().from(prices)).toHaveLength(0);
    expect((await priceGrid(db))[0].cells[0]).toMatchObject({ priceSom: null, source: null });
  });

  it("setPrice rejects 0, negatives and non-integers", async () => {
    const id = await saveProduct(db, product("Рис"));
    const pid = await savePackage(db, pkg(id));
    for (const bad of [0, -5, 1.5]) {
      await expect(setPrice(db, { packageId: pid, storeId: null, priceSom: bad })).rejects.toThrow();
    }
    expect(await db.select().from(prices)).toHaveLength(0);
  });
});

describe("product facts / list", () => {
  it("getProductFacts reports hasAnyPrice; listProducts counts packages", async () => {
    const a = await saveProduct(db, product("Рис"));
    const b = await saveProduct(db, product("Гречка"));
    const pa = await savePackage(db, pkg(a));
    await savePackage(db, pkg(a, "500 г"));
    await savePackage(db, pkg(b));
    await setPrice(db, { packageId: pa, storeId: null, priceSom: 100 });
    const facts = await getProductFacts(db, [a, b]);
    expect(facts.find((f) => f.id === a)?.hasAnyPrice).toBe(true);
    expect(facts.find((f) => f.id === b)?.hasAnyPrice).toBe(false);
    const list = await listProducts(db, { q: "ри" });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: "Рис", packageCount: 2, hasPrice: true });
  });

  it("prices of inactive stores do not count as having a price; base and active-store prices do", async () => {
    const off = await upsertStore(db, { code: "off", name: "Закрыт", priceMultiplier: 1, sortOrder: 1, active: false });
    const on = await upsertStore(db, { code: "on", name: "Открыт", priceMultiplier: 1, sortOrder: 2, active: true });
    const a = await saveProduct(db, product("Рис"));
    const b = await saveProduct(db, product("Гречка"));
    const c = await saveProduct(db, product("Соль"));
    const pa = await savePackage(db, pkg(a));
    const pb = await savePackage(db, pkg(b));
    const pc = await savePackage(db, pkg(c));
    await setPrice(db, { packageId: pa, storeId: off.id, priceSom: 100 });
    await setPrice(db, { packageId: pb, storeId: on.id, priceSom: 100 });
    await setPrice(db, { packageId: pc, storeId: null, priceSom: 100 });
    const facts = await getProductFacts(db, [a, b, c]);
    expect(facts.find((f) => f.id === a)?.hasAnyPrice).toBe(false);
    expect(facts.find((f) => f.id === b)?.hasAnyPrice).toBe(true);
    expect(facts.find((f) => f.id === c)?.hasAnyPrice).toBe(true);
    const list = await listProducts(db);
    expect(list.find((p) => p.id === a)?.hasPrice).toBe(false);
    expect(list.find((p) => p.id === b)?.hasPrice).toBe(true);
    expect(list.find((p) => p.id === c)?.hasPrice).toBe(true);
  });
});
