import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import path from "node:path";
import os from "node:os";
import { mkdtemp, mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { recipes, products } from "@/db/schema";
import { saveRecipe } from "@/db/queries/recipes";
import { loadDataDir } from "@/data/load";
import { importCatalog } from "@/data/import";
import { exportCatalog, writeExport } from "@/data/export";
import { IngredientSchema, ProductSchema } from "@/data/format";
import { slugify } from "@/lib/slug";
import { closeTestDb, resetTestDb, setupTestDb } from "../db/helpers";

const dir = path.join(__dirname, "..", "fixtures", "data-ok");
let db: Db;

beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

async function fixtureFiles(): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const rel of ["stores.json", "prices.csv"]) out.set(rel, await readFile(path.join(dir, rel), "utf8"));
  for (const sub of ["products", "recipes"]) {
    for (const f of await readdir(path.join(dir, sub))) out.set(`${sub}/${f}`, await readFile(path.join(dir, sub, f), "utf8"));
  }
  return out;
}

describe("exportCatalog", () => {
  it("import then export reproduces data-ok byte-for-byte", async () => {
    await importCatalog(db, await loadDataDir(dir));
    const out = await exportCatalog(db);
    const fx = await fixtureFiles();
    expect([...out.keys()].sort()).toEqual([...fx.keys()].sort());
    for (const [k, v] of fx) expect(out.get(k), k).toBe(v);
  });

  it("gives a slug-less recipe slugify(name) and saves it in the database", async () => {
    await importCatalog(db, await loadDataDir(dir));
    const [p] = await db.select().from(products).where(eq(products.name, "Яйца куриные"));
    const id = await saveRecipe(db, {
      name: "Яичница глазунья", cuisine: "kyrgyz", mealTypes: ["breakfast"], servings: 1, cookedYieldGrams: 100,
      activeMinutes: 5, totalMinutes: 5, equipmentAll: [], equipmentAny: [], kidFriendly: true, kidMinAge: null,
      fridgeDays: 0, freezable: false, reheat: "", photoUrl: null, sourceUrl: "", enabled: true,
      ingredients: [{ productId: p.id, gramsPerServing: 100, optional: false, note: "" }], steps: ["Пожарить."],
    });
    await db.update(recipes).set({ slug: null }).where(eq(recipes.id, id));
    const out = await exportCatalog(db);
    const file = `recipes/${slugify("Яичница глазунья")}.json`;
    expect(out.has(file)).toBe(true);
    expect(JSON.parse(out.get(file)!).name).toBe("Яичница глазунья");
    const [row] = await db.select().from(recipes).where(eq(recipes.id, id));
    expect(row.slug).toBe(slugify("Яичница глазунья"));
  });

  it("emits packages ordered by amount then label", async () => {
    await importCatalog(db, await loadDataDir(dir));
    const out = await exportCatalog(db);
    const eggs = JSON.parse(out.get("products/dairy.json")!).find((p: { name: string }) => p.name === "Яйца куриные");
    expect(eggs.packages.map((k: { amount: number }) => k.amount)).toEqual([1, 10]);
  });
});

describe("writeExport", () => {
  it("writes files, removes stale recipes and empty-department files, touches nothing else", async () => {
    await importCatalog(db, await loadDataDir(dir));
    const out = await exportCatalog(db);
    const target = await mkdtemp(path.join(os.tmpdir(), "export-"));
    await mkdir(path.join(target, "recipes"), { recursive: true });
    await mkdir(path.join(target, "products"), { recursive: true });
    await writeFile(path.join(target, "recipes", "old.json"), "{}\n");
    await writeFile(path.join(target, "products", "meat.json"), "[]\n");
    await writeFile(path.join(target, "README.md"), "keep");
    await writeExport(target, out);
    expect((await readdir(path.join(target, "recipes"))).sort()).toEqual(["omlet.json"]);
    expect((await readdir(path.join(target, "products"))).sort()).toEqual(["dairy.json", "grocery.json"]);
    expect(await readFile(path.join(target, "README.md"), "utf8")).toBe("keep");
    expect(await readFile(path.join(target, "stores.json"), "utf8")).toBe(out.get("stores.json"));
  });
});

describe("format tightening", () => {
  it("rejects optional:false and empty note", () => {
    expect(IngredientSchema.safeParse({ product: "x", grams: 1, optional: false }).success).toBe(false);
    expect(IngredientSchema.safeParse({ product: "x", grams: 1, note: "" }).success).toBe(false);
    expect(IngredientSchema.safeParse({ product: "x", grams: 1, optional: true, note: "a" }).success).toBe(true);
    expect(ProductSchema).toBeDefined();
  });
});
