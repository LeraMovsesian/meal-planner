import { DIETS, LABELS } from "@/db/enums";
import type { Allergen, Diet, Dislike, Equipment, MealType, Origin, Unit } from "@/db/enums";

export type ProductFacts = {
  id: number;
  name: string;
  unit: Unit;
  kcal: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  gramsPerPiece: number | null;
  edibleShare: number;
  origin: Origin;
  allergens: Allergen[];
  dislikeTags: Dislike[];
  containsPork: boolean;
  containsAlcohol: boolean;
  pregnancyUnsafe: boolean;
  isStaple: boolean;
  hasAnyPrice: boolean;
};

export type IngredientInput = { product: ProductFacts; gramsPerServing: number; optional: boolean };

export type RecipeInput = {
  name: string;
  mealTypes: MealType[];
  servings: number;
  cookedYieldGrams: number;
  equipmentAll: Equipment[];
  equipmentAny: Equipment[];
  steps: string[];
  ingredients: IngredientInput[];
};

export type Nutrition = { kcal: number; protein: number; fat: number; carbs: number; fiber: number };

const round1 = (x: number) => Math.round(x * 10) / 10;

export function nutritionPerServing(ings: IngredientInput[]): Nutrition {
  const sum = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0 };
  for (const { product: p, gramsPerServing: g, optional } of ings) {
    if (optional) continue;
    for (const k of ["kcal", "protein", "fat", "carbs", "fiber"] as const) {
      const v = p[k];
      if (v != null && Number.isFinite(v) && Number.isFinite(g)) sum[k] += (g * v) / 100;
    }
  }
  return {
    kcal: round1(sum.kcal),
    protein: round1(sum.protein),
    fat: round1(sum.fat),
    carbs: round1(sum.carbs),
    fiber: round1(sum.fiber),
  };
}

const ORIGIN_ALLERGEN: Partial<Record<Origin, Allergen>> = {
  fish: "fish",
  seafood: "seafood",
  egg: "eggs",
  honey: "honey",
};

/** Lowercase stems/synonyms by which a step text is considered to mention the equipment. */
const EQUIPMENT_STEMS: Record<Equipment, string[]> = {
  stove: ["плит", "огон", "конфорк", "кастрюл", "сковород", "сотейник"],
  oven: ["духовк", "запек", "запеч"],
  micro: ["микроволн", "свч"],
  multicooker: ["мультивар"],
  airfryer: ["аэрогрил", "аэрофрит"],
  blender: ["блендер", "пюрир"],
  steamer: ["пароварк", "на пару"],
  grillpan: ["гриль"],
  kazan: ["казан"],
};

export function deriveTags(ings: IngredientInput[]): {
  diets: Diet[];
  allergens: Allergen[];
  dislikes: Dislike[];
  pregnancySafe: boolean;
} {
  const products = ings.map((i) => i.product);
  const has = (...o: Origin[]) => products.some((p) => o.includes(p.origin));
  const allergens = new Set<Allergen>();
  const dislikes = new Set<Dislike>();
  for (const p of products) {
    p.allergens.forEach((a) => allergens.add(a));
    const fromOrigin = ORIGIN_ALLERGEN[p.origin];
    if (fromOrigin) allergens.add(fromOrigin);
    p.dislikeTags.forEach((d) => dislikes.add(d));
    if (p.origin === "meat") dislikes.add("red_meat");
    if (p.containsPork) dislikes.add("pork");
  }
  const ok: Record<Diet, boolean> = {
    omni: true,
    halal: !products.some((p) => p.containsPork || p.containsAlcohol),
    pescatarian: !has("meat", "poultry"),
    vegetarian: !has("meat", "poultry", "fish", "seafood"),
    vegan: products.every((p) => p.origin === "plant"),
  };
  return {
    diets: DIETS.filter((d) => ok[d]),
    allergens: [...allergens],
    dislikes: [...dislikes],
    pregnancySafe: !products.some((p) => p.pregnancyUnsafe),
  };
}

const KCAL_RANGES: Record<MealType, [number, number]> = {
  breakfast: [150, 700],
  lunch: [250, 1000],
  dinner: [250, 1000],
  snack: [50, 400],
};

export function checkRecipe(r: RecipeInput): string[] {
  const errors: string[] = [];
  if (r.ingredients.length === 0) errors.push("Нет ингредиентов");
  if (r.steps.length === 0) errors.push("Нет шагов");
  if (r.mealTypes.length === 0) errors.push("Не указан приём пищи");

  const seen = new Set<string>();
  const once = (msg: string) => {
    if (!seen.has(msg)) {
      seen.add(msg);
      errors.push(msg);
    }
  };
  for (const { product: p, optional } of r.ingredients) {
    if (!optional && (p.kcal == null || p.protein == null || p.fat == null || p.carbs == null)) {
      once(`Нет КБЖУ у продукта: ${p.name}`);
    }
    if (!p.hasAnyPrice) once(`Нет цены у продукта: ${p.name}`);
    if (!(p.edibleShare > 0)) once(`Доля съедобной части 0 у продукта: ${p.name}`);
  }

  if (r.mealTypes.length > 0) {
    const { kcal } = nutritionPerServing(r.ingredients);
    const fits = r.mealTypes.some((m) => kcal >= KCAL_RANGES[m][0] && kcal <= KCAL_RANGES[m][1]);
    if (!fits) errors.push(`Калорийность порции ${kcal} ккал вне диапазона`);
  }

  for (const { product: p, gramsPerServing: g } of r.ingredients) {
    if (p.isStaple) continue;
    if (g > 600 || g < 0.5) errors.push(`Ингредиент ${p.name}: ${g} г на порцию — нереалистично`);
  }

  if (r.equipmentAll.length === 0 && r.equipmentAny.length === 0) errors.push("Техника не указана");
  const text = r.steps.join("\n").toLowerCase();
  const mentioned = (e: Equipment) => EQUIPMENT_STEMS[e].some((stem) => text.includes(stem));
  for (const e of r.equipmentAll) {
    if (!mentioned(e)) errors.push(`В шагах не упомянута техника: ${LABELS[e]}`);
  }
  if (r.equipmentAny.length > 0 && !r.equipmentAny.some(mentioned)) {
    errors.push(`В шагах не упомянута ни одна техника из: ${r.equipmentAny.map((e) => LABELS[e]).join(", ")}`);
  }
  if (!(r.cookedYieldGrams > 0)) errors.push("Выход готового блюда не указан");
  return errors;
}
