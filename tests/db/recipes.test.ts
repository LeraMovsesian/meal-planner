import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { saveProduct, savePackage, type ProductInput } from "@/db/queries/products";
import { setPrice } from "@/db/queries/prices";
import { getRecipeView, listRecipes, recheckRecipes, saveRecipe, type RecipeFormInput } from "@/db/queries/recipes";
import { closeTestDb, resetTestDb, setupTestDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

const product = (name: string, over: Partial<ProductInput> = {}): ProductInput => ({
  name, department: "grocery", unit: "g", kcal: 300, protein: 10, fat: 5, carbs: 30, fiber: null,
  gramsPerPiece: null, edibleShare: 1, origin: "plant", allergens: [], dislikeTags: [],
  containsPork: false, containsAlcohol: false, pregnancyUnsafe: false, isStaple: false, nutritionSource: "", ...over,
});
async function priced(name: string, over: Partial<ProductInput> = {}, price = true) {
  const id = await saveProduct(db, product(name, over));
  if (price) {
    const pk = await savePackage(db, { productId: id, label: "1 кг", amount: 1000, isLoose: false, step: null });
    await setPrice(db, { packageId: pk, storeId: null, priceSom: 100 });
  }
  return id;
}
const recipe = (ings: { productId: number; gramsPerServing: number }[], over: Partial<RecipeFormInput> = {}): RecipeFormInput => ({
  name: "Плов", cuisine: "узбекская", mealTypes: ["lunch"], servings: 4, cookedYieldGrams: 1200,
  activeMinutes: 30, totalMinutes: 90, equipmentAll: ["stove"], equipmentAny: [], kidFriendly: true, kidMinAge: null,
  fridgeDays: 3, freezable: false, reheat: "", photoUrl: null, sourceUrl: "", enabled: true,
  ingredients: ings.map((i) => ({ ...i, optional: false, note: "" })), steps: ["Обжарить на плите", "Варить"], ...over,
});

describe("recipes", () => {
  it("saveRecipe stores ingredients and steps and marks ok", async () => {
    const rice = await priced("Рис");
    const meat = await priced("Говядина", { origin: "meat" });
    const id = await saveRecipe(db, recipe([{ productId: rice, gramsPerServing: 80 }, { productId: meat, gramsPerServing: 100 }]));
    const v = await getRecipeView(db, id);
    expect(v?.checkStatus).toBe("ok");
    expect(v?.errors).toEqual([]);
    expect(v?.ingredients.map((i) => i.productName)).toEqual(["Рис", "Говядина"]);
    expect(v?.steps).toEqual(["Обжарить на плите", "Варить"]);
    expect(v?.nutrition.kcal).toBe(540);
    expect(v?.tags.diets).not.toContain("vegetarian");
    // resave replaces children
    await saveRecipe(db, { ...recipe([{ productId: rice, gramsPerServing: 80 }], { steps: ["Один"] }), id });
    const v2 = await getRecipeView(db, id);
    expect(v2?.ingredients).toHaveLength(1);
    expect(v2?.steps).toEqual(["Один"]);
  });

  it("saveRecipe marks errors when product lacks price", async () => {
    const rice = await priced("Рис", {}, false);
    const id = await saveRecipe(db, recipe([{ productId: rice, gramsPerServing: 100 }]));
    const v = await getRecipeView(db, id);
    expect(v?.checkStatus).toBe("errors");
    expect(v?.errors).toContain("Нет цены у продукта: Рис");
  });

  it("recheckRecipes flips status after price added", async () => {
    const rice = await priced("Рис", {}, false);
    const other = await priced("Гречка", {}, false);
    const a = await saveRecipe(db, recipe([{ productId: rice, gramsPerServing: 100 }]));
    const b = await saveRecipe(db, recipe([{ productId: other, gramsPerServing: 100 }], { name: "Каша" }));
    const pk = await savePackage(db, { productId: rice, label: "1 кг", amount: 1000, isLoose: false, step: null });
    await setPrice(db, { packageId: pk, storeId: null, priceSom: 90 });
    await recheckRecipes(db, rice);
    expect((await getRecipeView(db, a))?.checkStatus).toBe("ok");
    expect((await getRecipeView(db, b))?.checkStatus).toBe("errors");
    const stored = await listRecipes(db, { status: "ok" });
    expect(stored.map((r) => r.id)).toEqual([a]);
  });

  it("listRecipes filters by status and returns kcal", async () => {
    const rice = await priced("Рис");
    const bad = await priced("Нет цены", {}, false);
    const ok = await saveRecipe(db, recipe([{ productId: rice, gramsPerServing: 100 }]));
    const err = await saveRecipe(db, recipe([{ productId: bad, gramsPerServing: 100 }], { name: "Черновик", enabled: false }));
    const all = await listRecipes(db);
    expect(all).toHaveLength(2);
    const okRow = all.find((r) => r.id === ok)!;
    expect(okRow.kcal).toBe(300);
    expect(okRow.diets).toContain("vegan");
    expect(okRow.errorCount).toBe(0);
    expect((await listRecipes(db, { status: "errors" })).map((r) => r.id)).toEqual([err]);
    expect((await listRecipes(db, { enabled: false })).map((r) => r.id)).toEqual([err]);
    expect((await listRecipes(db, { q: "плов" })).map((r) => r.id)).toEqual([ok]);
    expect((await listRecipes(db, { mealType: "dinner" }))).toHaveLength(0);
  });
});

describe("recipe slug on save", () => {
  it("assigns slugify(name) and then -2, -3 on conflicts; keeps slug on edit", async () => {
    const p = await priced("Рис");
    const a = await saveRecipe(db, recipe([{ productId: p, gramsPerServing: 80 }]));
    const b = await saveRecipe(db, recipe([{ productId: p, gramsPerServing: 80 }]));
    const c = await saveRecipe(db, recipe([{ productId: p, gramsPerServing: 80 }], { slug: "" }));
    expect((await getRecipeView(db, a))!.slug).toBe("plov");
    expect((await getRecipeView(db, b))!.slug).toBe("plov-2");
    expect((await getRecipeView(db, c))!.slug).toBe("plov-3");
    await saveRecipe(db, recipe([{ productId: p, gramsPerServing: 90 }], { id: b, name: "Другое имя" }));
    expect((await getRecipeView(db, b))!.slug).toBe("plov-2");
  });
  it("uses an explicit slug as is", async () => {
    const p = await priced("Рис");
    const id = await saveRecipe(db, recipe([{ productId: p, gramsPerServing: 80 }], { slug: "my-plov" }));
    expect((await getRecipeView(db, id))!.slug).toBe("my-plov");
  });
});
