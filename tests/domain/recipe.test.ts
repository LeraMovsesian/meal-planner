import { describe, it, expect } from "vitest";
import {
  nutritionPerServing,
  deriveTags,
  checkRecipe,
  type ProductFacts,
  type IngredientInput,
  type RecipeInput,
} from "@/domain/recipe";

let nextId = 1;
function product(over: Partial<ProductFacts>): ProductFacts {
  return {
    id: nextId++,
    name: "Продукт",
    unit: "g",
    kcal: 100,
    protein: 10,
    fat: 5,
    carbs: 10,
    fiber: 1,
    gramsPerPiece: null,
    edibleShare: 1,
    origin: "plant",
    allergens: [],
    dislikeTags: [],
    containsPork: false,
    containsAlcohol: false,
    pregnancyUnsafe: false,
    isStaple: false,
    hasAnyPrice: true,
    ...over,
  };
}

const beef = product({ name: "Говядина", kcal: 187, protein: 19, fat: 12, carbs: 0, fiber: 0, origin: "meat" });
const rice = product({ name: "Рис", kcal: 344, protein: 7, fat: 1, carbs: 76, fiber: 1, origin: "plant" });
const onion = product({ name: "Лук", kcal: 41, origin: "plant", dislikeTags: ["onion"] });
const porkSausage = product({ name: "Колбаса свиная", origin: "meat", containsPork: true });
const curd = product({ name: "Творог", origin: "dairy", allergens: ["lactose"] });
const honey = product({ name: "Мёд", origin: "honey", allergens: ["honey"] });
const salmon = product({ name: "Лосось", origin: "fish", allergens: ["fish"], pregnancyUnsafe: false });

const ing = (p: ProductFacts, g: number, optional = false): IngredientInput => ({
  product: p,
  gramsPerServing: g,
  optional,
});

function recipe(over: Partial<RecipeInput>): RecipeInput {
  return {
    name: "Плов",
    mealTypes: ["lunch"],
    servings: 4,
    cookedYieldGrams: 300,
    equipmentAll: ["stove"],
    equipmentAny: [],
    steps: ["Готовить на плите до готовности"],
    ingredients: [ing(beef, 150), ing(rice, 70)],
    ...over,
  };
}

describe("nutritionPerServing", () => {
  it("nutrition sums ingredients per serving", () => {
    const n = nutritionPerServing([ing(beef, 150), ing(rice, 70)]);
    expect(n.kcal).toBe(521.3);
  });

  it("optional ingredients excluded from nutrition", () => {
    const n = nutritionPerServing([ing(beef, 150), ing(rice, 70), ing(onion, 500, true)]);
    expect(n.kcal).toBe(521.3);
  });
});

describe("deriveTags", () => {
  it("plov with beef is omni+halal, not vegetarian, has red_meat", () => {
    const t = deriveTags([ing(beef, 150), ing(rice, 70), ing(onion, 30)]);
    expect(t.diets).toEqual(["omni", "halal"]);
    expect(t.diets).not.toContain("vegetarian");
    expect(t.dislikes).toContain("red_meat");
    expect(t.dislikes).toContain("onion");
  });

  it("pork sausage breaks halal and adds pork dislike", () => {
    const t = deriveTags([ing(porkSausage, 100), ing(rice, 70)]);
    expect(t.diets).not.toContain("halal");
    expect(t.diets).toContain("omni");
    expect(t.dislikes).toContain("pork");
  });

  it("honey dish is vegetarian but not vegan", () => {
    const t = deriveTags([ing(honey, 20), ing(curd, 150)]);
    expect(t.diets).toContain("vegetarian");
    expect(t.diets).not.toContain("vegan");
    expect(t.allergens).toEqual(expect.arrayContaining(["honey", "lactose"]));
  });

  it("salmon dish is pescatarian, not vegetarian", () => {
    const t = deriveTags([ing(salmon, 150), ing(rice, 70)]);
    expect(t.diets).toContain("pescatarian");
    expect(t.diets).not.toContain("vegetarian");
    expect(t.pregnancySafe).toBe(true);
  });
});

describe("deriveTags allergens from origin", () => {
  it.each([
    ["fish", "fish"],
    ["seafood", "seafood"],
    ["egg", "eggs"],
    ["honey", "honey"],
  ] as const)("origin %s yields allergen %s even without explicit allergens", (origin, allergen) => {
    const t = deriveTags([ing(product({ name: "X", origin }), 50)]);
    expect(t.allergens).toContain(allergen);
  });

  it("unions origin allergens with explicit ones without duplicates", () => {
    const t = deriveTags([ing(salmon, 100), ing(curd, 100)]);
    expect(t.allergens.filter((a) => a === "fish")).toHaveLength(1);
    expect(t.allergens).toEqual(expect.arrayContaining(["fish", "lactose"]));
  });

  it("plant and meat origins add no allergens", () => {
    expect(deriveTags([ing(rice, 70), ing(beef, 100)]).allergens).toEqual([]);
  });
});

describe("checkRecipe equipment mentioned in steps", () => {
  it("passes when all required equipment is mentioned via stem or synonym", () => {
    const errs = checkRecipe(
      recipe({ equipmentAll: ["stove", "oven"], steps: ["Обжарьте на сковороде", "Запеките в духовке 20 минут"] }),
    );
    expect(errs).toEqual([]);
  });

  it("fails for equipmentAll when one item is not mentioned", () => {
    const errs = checkRecipe(recipe({ equipmentAll: ["stove", "oven"], steps: ["Обжарьте на сковороде"] }));
    expect(errs).toContain("В шагах не упомянута техника: духовка");
    expect(errs.some((e) => e.includes("плита"))).toBe(false);
  });

  it("passes for equipmentAny when at least one is mentioned", () => {
    const errs = checkRecipe(
      recipe({ equipmentAll: [], equipmentAny: ["kazan", "multicooker"], steps: ["Тушите в казане"] }),
    );
    expect(errs).toEqual([]);
  });

  it("fails for equipmentAny when none is mentioned", () => {
    const errs = checkRecipe(
      recipe({ equipmentAll: [], equipmentAny: ["kazan", "multicooker"], steps: ["Тушите 30 минут"] }),
    );
    expect(errs).toContain("В шагах не упомянута ни одна техника из: казан, мультиварка");
  });

  it("matching is case-insensitive", () => {
    expect(checkRecipe(recipe({ equipmentAll: ["blender"], steps: ["Взбейте БЛЕНДЕРОМ"] }))).toEqual([]);
  });
});

describe("checkRecipe", () => {
  it("check flags missing nutrition and zero edible share without NaN", () => {
    const noNutri = product({ name: "Загадка", kcal: null, protein: null, fat: null, carbs: null, fiber: null });
    const zeroEdible = product({ name: "Кость", edibleShare: 0 });
    const ings = [ing(noNutri, 100), ing(zeroEdible, 100)];
    const n = nutritionPerServing(ings);
    for (const v of Object.values(n)) expect(Number.isFinite(v)).toBe(true);
    const errs = checkRecipe(recipe({ ingredients: ings }));
    expect(errs).toContain("Нет КБЖУ у продукта: Загадка");
    expect(errs).toContain("Доля съедобной части 0 у продукта: Кость");
  });

  it("check flags kcal out of range for breakfast", () => {
    const fat = product({ name: "Масло", kcal: 900, origin: "plant" });
    const errs = checkRecipe(recipe({ mealTypes: ["breakfast"], ingredients: [ing(fat, 100)] }));
    expect(errs.some((e) => e.includes("вне диапазона"))).toBe(true);
  });

  it("valid recipe passes check", () => {
    expect(checkRecipe(recipe({}))).toEqual([]);
  });
});
