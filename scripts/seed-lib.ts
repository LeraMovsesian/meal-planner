/**
 * Create-only demo seed: stores, default settings, 12 products with packages and
 * base prices, and 2 recipes. Existing rows (store by code, product by name,
 * package by product + label, recipe by name) are never modified; a base price
 * is only set for a package that has none. PRICES ARE DEMO PLACEHOLDERS, real
 * ones come in step 2.
 */
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import type { Allergen, Department, Dislike, Equipment, Origin, Unit } from "@/db/enums";
import { packages, prices, products, settings } from "@/db/schema";
import { saveProduct, savePackage, type ProductInput } from "@/db/queries/products";
import { setPrice } from "@/db/queries/prices";
import { listRecipes, recheckRecipes, saveRecipe } from "@/db/queries/recipes";
import { DEFAULT_SETTINGS, setSetting } from "@/db/queries/settings";
import { listStores, upsertStore } from "@/db/queries/stores";

const SOURCE = "USDA/Скурихин (демо)";

const STORES = [
  { code: "globus", name: "Глобус" },
  { code: "alma", name: "Алма" },
  { code: "narodny", name: "Народный" },
  { code: "spar", name: "SPAR" },
  { code: "azia", name: "Азия" },
  { code: "azbuka", name: "Азбука" },
];

type Demo = {
  name: string;
  department: Department;
  unit: Unit;
  origin: Origin;
  kcal: number; protein: number; fat: number; carbs: number; fiber: number;
  gramsPerPiece?: number;
  allergens?: Allergen[];
  dislikeTags?: Dislike[];
  isStaple?: boolean;
  pkg: { label: string; amount: number; isLoose?: boolean; step?: number };
  priceSom: number;
};

// Nutrition per 100 g (ml-products are treated as 1 ml ~ 1 g for the demo).
const PRODUCTS: Demo[] = [
  { name: "Говядина (мякоть)", department: "meat", unit: "g", origin: "meat", kcal: 187, protein: 18.9, fat: 12.4, carbs: 0, fiber: 0, dislikeTags: ["red_meat"], pkg: { label: "1 кг", amount: 1000, isLoose: true, step: 100 }, priceSom: 750 },
  { name: "Куриная грудка", department: "meat", unit: "g", origin: "poultry", kcal: 113, protein: 23.6, fat: 1.9, carbs: 0.4, fiber: 0, pkg: { label: "1 кг", amount: 1000, isLoose: true, step: 100 }, priceSom: 450 },
  { name: "Рис девзира", department: "grocery", unit: "g", origin: "plant", kcal: 344, protein: 7.0, fat: 0.6, carbs: 75, fiber: 1.3, pkg: { label: "1 кг", amount: 1000 }, priceSom: 220 },
  { name: "Морковь жёлтая", department: "vegetables", unit: "g", origin: "plant", kcal: 35, protein: 1.3, fat: 0.1, carbs: 6.9, fiber: 2.4, pkg: { label: "1 кг", amount: 1000, isLoose: true, step: 100 }, priceSom: 60 },
  { name: "Лук репчатый", department: "vegetables", unit: "g", origin: "plant", kcal: 41, protein: 1.4, fat: 0.2, carbs: 8.2, fiber: 1.7, dislikeTags: ["onion"], pkg: { label: "1 кг", amount: 1000, isLoose: true, step: 100 }, priceSom: 45 },
  { name: "Масло подсолнечное", department: "grocery", unit: "ml", origin: "plant", kcal: 899, protein: 0, fat: 99.9, carbs: 0, fiber: 0, isStaple: true, pkg: { label: "1 л", amount: 1000 }, priceSom: 190 },
  { name: "Соль", department: "spices", unit: "g", origin: "plant", kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, isStaple: true, pkg: { label: "1 кг", amount: 1000 }, priceSom: 30 },
  { name: "Гречка", department: "grocery", unit: "g", origin: "plant", kcal: 313, protein: 12.6, fat: 3.3, carbs: 62, fiber: 10, pkg: { label: "900 г", amount: 900 }, priceSom: 120 },
  { name: "Яйца куриные", department: "dairy", unit: "pcs", origin: "egg", kcal: 157, protein: 12.7, fat: 11.5, carbs: 0.7, fiber: 0, gramsPerPiece: 55, allergens: ["eggs"], pkg: { label: "10 шт", amount: 10 }, priceSom: 140 },
  { name: "Молоко 2,5%", department: "dairy", unit: "ml", origin: "dairy", kcal: 52, protein: 2.8, fat: 2.5, carbs: 4.7, fiber: 0, allergens: ["lactose"], pkg: { label: "1 л", amount: 1000 }, priceSom: 85 },
  { name: "Творог 5%", department: "dairy", unit: "g", origin: "dairy", kcal: 121, protein: 17.2, fat: 5, carbs: 1.8, fiber: 0, allergens: ["lactose"], pkg: { label: "400 г", amount: 400 }, priceSom: 160 },
  { name: "Картофель", department: "vegetables", unit: "g", origin: "plant", kcal: 77, protein: 2, fat: 0.4, carbs: 16.3, fiber: 2.2, pkg: { label: "1 кг", amount: 1000, isLoose: true, step: 100 }, priceSom: 40 },
];

async function seedStores(db: Db) {
  const existing = new Set((await listStores(db)).map((s) => s.code));
  for (const [i, s] of STORES.entries()) {
    if (existing.has(s.code)) continue;
    await upsertStore(db, { code: s.code, name: s.name, priceMultiplier: 1.0, sortOrder: i + 1, active: true });
  }
}

async function seedSettings(db: Db) {
  const have = new Set((await db.select({ key: settings.key }).from(settings)).map((r) => r.key));
  if (!have.has("promoBanner")) await setSetting(db, "promoBanner", DEFAULT_SETTINGS.promoBanner);
  if (!have.has("childCoefficients")) await setSetting(db, "childCoefficients", DEFAULT_SETTINGS.childCoefficients);
}

async function seedProducts(db: Db): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const d of PRODUCTS) {
    const [cur] = await db.select({ id: products.id }).from(products).where(eq(products.name, d.name));
    let productId = cur?.id;
    if (productId === undefined) {
      const input: ProductInput = {
        name: d.name,
        department: d.department,
        unit: d.unit,
        kcal: d.kcal, protein: d.protein, fat: d.fat, carbs: d.carbs, fiber: d.fiber,
        gramsPerPiece: d.gramsPerPiece ?? null,
        edibleShare: 1,
        origin: d.origin,
        allergens: d.allergens ?? [],
        dislikeTags: d.dislikeTags ?? [],
        containsPork: false,
        containsAlcohol: false,
        pregnancyUnsafe: false,
        isStaple: d.isStaple ?? false,
        nutritionSource: SOURCE,
      };
      productId = await saveProduct(db, input);
    }
    ids.set(d.name, productId);
    const existingPkgs = await db.select({ id: packages.id, label: packages.label }).from(packages).where(eq(packages.productId, productId));
    let packageId = existingPkgs.find((p) => p.label === d.pkg.label)?.id;
    if (packageId === undefined) {
      packageId = await savePackage(db, {
        productId,
        label: d.pkg.label,
        amount: d.pkg.amount,
        isLoose: d.pkg.isLoose ?? false,
        step: d.pkg.step ?? null,
      });
    }
    const [base] = await db.select({ id: prices.id }).from(prices).where(and(eq(prices.packageId, packageId), isNull(prices.storeId)));
    if (!base) await setPrice(db, { packageId, storeId: null, priceSom: d.priceSom });
  }
  return ids;
}

async function seedRecipes(db: Db, ids: Map<string, number>) {
  const pid = (n: string) => {
    const v = ids.get(n);
    if (v === undefined) throw new Error(`Product ${n} missing`);
    return v;
  };
  const ing = (name: string, g: number, note = "") => ({ productId: pid(name), gramsPerServing: g, optional: false, note });
  const defs = [
    {
      name: "Плов с говядиной",
      cuisine: "Узбекская",
      cookedYieldGrams: 1300,
      activeMinutes: 40,
      totalMinutes: 110,
      equipmentAny: ["kazan", "stove", "multicooker"] as const,
      equipmentAll: [] as readonly Equipment[],
      kidFriendly: true,
      kidMinAge: 3,
      fridgeDays: 3,
      freezable: true,
      reheat: "Разогреть в сковороде с каплей воды или в микроволновке 2–3 минуты.",
      ingredients: [
        ing("Говядина (мякоть)", 90, "кубиками 2–3 см"),
        ing("Рис девзира", 90),
        ing("Морковь жёлтая", 80, "соломкой"),
        ing("Лук репчатый", 30),
        ing("Масло подсолнечное", 12),
        ing("Соль", 3),
      ],
      steps: [
        "Рис промойте в нескольких водах до прозрачной воды и залейте тёплой солёной водой на 30 минут.",
        "Мясо нарежьте кубиками, лук полукольцами, морковь соломкой.",
        "В казане разогрейте масло, обжарьте мясо до золотистой корочки, затем добавьте лук и жарьте до мягкости.",
        "Добавьте морковь, посолите, влейте стакан горячей воды и тушите зирвак под крышкой 30 минут.",
        "Откиньте рис, ровным слоем выложите на зирвак, долейте кипяток на два пальца выше риса и варите на сильном огне без крышки, пока вода не уйдёт.",
        "Соберите рис горкой, накройте крышкой, уберите огонь до минимума и томите 20 минут. Перед подачей аккуратно перемешайте.",
      ],
    },
    {
      name: "Гречка с курицей",
      cuisine: "Домашняя",
      cookedYieldGrams: 1300,
      activeMinutes: 25,
      totalMinutes: 45,
      equipmentAny: [] as const,
      equipmentAll: ["stove"] as const,
      kidFriendly: true,
      kidMinAge: 3,
      fridgeDays: 3,
      freezable: true,
      reheat: "Прогреть на сковороде или в микроволновке 2 минуты, добавив ложку воды.",
      ingredients: [
        ing("Куриная грудка", 120, "кубиками"),
        ing("Гречка", 80),
        ing("Лук репчатый", 30),
        ing("Морковь жёлтая", 30, "тёртая"),
        ing("Масло подсолнечное", 8),
        ing("Соль", 2),
      ],
      steps: [
        "Гречку переберите и промойте холодной водой.",
        "Курицу нарежьте небольшими кубиками, лук мелко порубите, морковь натрите на крупной тёрке.",
        "В кастрюле с толстым дном разогрейте масло и обжарьте курицу 5–7 минут до белого цвета.",
        "Добавьте лук и морковь, готовьте ещё 5 минут, помешивая.",
        "Всыпьте гречку, посолите, залейте горячей водой на два пальца выше крупы. Доведите до кипения.",
        "Накройте крышкой, убавьте огонь и варите 15–18 минут до готовности. Дайте постоять 10 минут под крышкой.",
      ],
    },
  ];
  const existing = new Set((await listRecipes(db)).map((r) => r.name));
  for (const d of defs) {
    if (existing.has(d.name)) continue;
    await saveRecipe(db, {
      name: d.name,
      cuisine: d.cuisine,
      mealTypes: ["lunch", "dinner"],
      servings: 4,
      cookedYieldGrams: d.cookedYieldGrams,
      activeMinutes: d.activeMinutes,
      totalMinutes: d.totalMinutes,
      equipmentAll: [...(d.equipmentAll ?? [])],
      equipmentAny: [...d.equipmentAny],
      kidFriendly: d.kidFriendly,
      kidMinAge: d.kidMinAge,
      fridgeDays: d.fridgeDays,
      freezable: d.freezable,
      reheat: d.reheat,
      photoUrl: null,
      sourceUrl: "",
      enabled: true,
      ingredients: d.ingredients,
      steps: d.steps,
    });
  }
  await recheckRecipes(db);
  const all = await listRecipes(db);
  const bad = defs.map((d) => all.find((r) => r.name === d.name)).filter((r) => !r || r.checkStatus !== "ok");
  if (bad.length) throw new Error(`Seed recipes failed the check: ${JSON.stringify(bad)}`);
}

export async function seedAll(db: Db): Promise<void> {
  await seedStores(db);
  await seedSettings(db);
  const ids = await seedProducts(db);
  await seedRecipes(db, ids);
}
