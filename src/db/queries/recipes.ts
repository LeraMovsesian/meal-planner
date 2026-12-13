import { and, asc, eq, ilike, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import type { Diet, Equipment, MealType } from "@/db/enums";
import { products, recipeIngredients, recipes, recipeSteps } from "@/db/schema";
import { checkRecipe, deriveTags, nutritionPerServing, type IngredientInput, type Nutrition, type ProductFacts } from "@/domain/recipe";
import { slugify } from "@/lib/slug";
import { getProductFacts } from "./products";

type Tx = Pick<Db, "select" | "insert" | "update" | "delete" | "selectDistinct" | "execute">;

export type RecipeFormInput = {
  id?: number;
  /** Empty/absent: keep the current slug, or derive one from the name. */
  slug?: string | null;
  name: string;
  cuisine: string;
  mealTypes: MealType[];
  servings: number;
  cookedYieldGrams: number;
  activeMinutes: number;
  totalMinutes: number;
  equipmentAll: Equipment[];
  equipmentAny: Equipment[];
  kidFriendly: boolean;
  kidMinAge: number | null;
  fridgeDays: number;
  freezable: boolean;
  reheat: string;
  photoUrl: string | null;
  sourceUrl: string;
  enabled: boolean;
  ingredients: { productId: number; gramsPerServing: number; optional: boolean; note: string }[];
  steps: string[];
};

export type RecipeListItem = {
  id: number;
  name: string;
  mealTypes: MealType[];
  kcal: number;
  diets: Diet[];
  checkStatus: "ok" | "errors";
  errorCount: number;
  enabled: boolean;
};

export type RecipeView = typeof recipes.$inferSelect & {
  ingredients: { productId: number; productName: string; gramsPerServing: number; optional: boolean; note: string }[];
  steps: string[];
  nutrition: Nutrition;
  tags: ReturnType<typeof deriveTags>;
  errors: string[];
};

type RecipeRow = typeof recipes.$inferSelect;
type IngRow = typeof recipeIngredients.$inferSelect;

/** Pure assembly: recipe row + its ingredient/step rows + product facts -> derived data. */
function derive(r: RecipeRow, ings: IngRow[], steps: string[], facts: Map<number, ProductFacts>) {
  const ingredients: IngredientInput[] = ings.flatMap((i) => {
    const product = facts.get(i.productId);
    return product ? [{ product, gramsPerServing: i.gramsPerServing, optional: i.optional }] : [];
  });
  return {
    ingredients,
    nutrition: nutritionPerServing(ingredients),
    tags: deriveTags(ingredients),
    errors: checkRecipe({
      name: r.name,
      mealTypes: r.mealTypes as MealType[],
      servings: r.servings,
      cookedYieldGrams: r.cookedYieldGrams,
      equipmentAll: r.equipmentAll as Equipment[],
      equipmentAny: r.equipmentAny as Equipment[],
      steps,
      ingredients,
    }),
  };
}

/** Loads everything for the given recipes in a fixed number of queries. */
async function loadBulk(tx: Tx, ids: number[]) {
  const rows = ids.length ? await tx.select().from(recipes).where(inArray(recipes.id, ids)).orderBy(asc(recipes.id)) : [];
  if (rows.length === 0) return { rows, ingsBy: new Map<number, IngRow[]>(), stepsBy: new Map<number, string[]>(), facts: new Map<number, ProductFacts>() };
  const ings = await tx.select().from(recipeIngredients).where(inArray(recipeIngredients.recipeId, ids)).orderBy(asc(recipeIngredients.sortOrder), asc(recipeIngredients.id));
  const steps = await tx.select().from(recipeSteps).where(inArray(recipeSteps.recipeId, ids)).orderBy(asc(recipeSteps.position));
  const facts = new Map((await getProductFacts(tx as Db, [...new Set(ings.map((i) => i.productId))])).map((f) => [f.id, f]));
  const ingsBy = new Map<number, IngRow[]>();
  for (const i of ings) (ingsBy.get(i.recipeId) ?? ingsBy.set(i.recipeId, []).get(i.recipeId)!).push(i);
  const stepsBy = new Map<number, string[]>();
  for (const s of steps) (stepsBy.get(s.recipeId) ?? stepsBy.set(s.recipeId, []).get(s.recipeId)!).push(s.text);
  return { rows, ingsBy, stepsBy, facts };
}

async function recheckIds(tx: Tx, ids: number[]): Promise<void> {
  const { rows, ingsBy, stepsBy, facts } = await loadBulk(tx, ids);
  for (const r of rows) {
    const { errors } = derive(r, ingsBy.get(r.id) ?? [], stepsBy.get(r.id) ?? [], facts);
    const status = errors.length === 0 ? "ok" : "errors";
    if (status !== r.checkStatus || errors.join("\n") !== r.checkErrors.join("\n")) {
      await tx.update(recipes).set({ checkStatus: status, checkErrors: errors }).where(eq(recipes.id, r.id));
    }
  }
}

/** slugify(name), with -2, -3, ... appended until unused (ignoring recipe `selfId`). */
async function uniqueSlug(tx: Tx, name: string, selfId?: number): Promise<string> {
  const base = slugify(name) || "recipe";
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const [clash] = await tx.select({ id: recipes.id }).from(recipes).where(eq(recipes.slug, candidate)).limit(1);
    if (!clash || clash.id === selfId) return candidate;
  }
}

export async function saveRecipe(db: Db, input: RecipeFormInput): Promise<number> {
  const { id, ingredients, steps, slug: slugIn, ...values } = input;
  return db.transaction(async (tx) => {
    let recipeId: number;
    const explicit = slugIn?.trim() || undefined;
    if (id === undefined) {
      const slug = explicit ?? (await uniqueSlug(tx, values.name));
      const [row] = await tx.insert(recipes).values({ ...values, slug, updatedAt: new Date() }).returning({ id: recipes.id });
      recipeId = row.id;
    } else {
      const [cur] = await tx.select({ slug: recipes.slug }).from(recipes).where(eq(recipes.id, id));
      if (!cur) throw new Error(`Recipe ${id} not found`);
      const slug = explicit ?? cur.slug ?? (await uniqueSlug(tx, values.name, id));
      const [row] = await tx.update(recipes).set({ ...values, slug, updatedAt: new Date() }).where(eq(recipes.id, id)).returning({ id: recipes.id });
      recipeId = row.id;
      await tx.delete(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId));
      await tx.delete(recipeSteps).where(eq(recipeSteps.recipeId, recipeId));
    }
    if (ingredients.length) {
      await tx.insert(recipeIngredients).values(ingredients.map((i, n) => ({ ...i, recipeId, sortOrder: n })));
    }
    if (steps.length) {
      await tx.insert(recipeSteps).values(steps.map((text, n) => ({ recipeId, position: n + 1, text })));
    }
    await recheckIds(tx, [recipeId]);
    return recipeId;
  });
}

/** Recompute check status for all recipes, or only those containing `productId`. */
export async function recheckRecipes(db: Db, productId?: number): Promise<void> {
  const ids =
    productId === undefined
      ? (await db.select({ id: recipes.id }).from(recipes)).map((r) => r.id)
      : (await db.selectDistinct({ id: recipeIngredients.recipeId }).from(recipeIngredients).where(eq(recipeIngredients.productId, productId))).map((r) => r.id);
  await recheckIds(db, ids);
}

export async function listRecipes(
  db: Db,
  filter: { q?: string; mealType?: MealType; status?: "ok" | "errors"; enabled?: boolean } = {},
): Promise<RecipeListItem[]> {
  const conds = [];
  const q = filter.q?.trim();
  if (q) conds.push(ilike(recipes.name, `%${q.replace(/[\\%_]/g, "\\$&")}%`));
  if (filter.mealType) conds.push(sql`${filter.mealType} = ANY(${recipes.mealTypes})`);
  if (filter.status) conds.push(eq(recipes.checkStatus, filter.status));
  if (filter.enabled !== undefined) conds.push(eq(recipes.enabled, filter.enabled));
  const found = await db.select({ id: recipes.id }).from(recipes).where(conds.length ? and(...conds) : undefined);
  const { rows, ingsBy, stepsBy, facts } = await loadBulk(db, found.map((r) => r.id));
  return rows
    .map((r) => {
      const d = derive(r, ingsBy.get(r.id) ?? [], stepsBy.get(r.id) ?? [], facts);
      return {
        id: r.id,
        name: r.name,
        mealTypes: r.mealTypes as MealType[],
        kcal: d.nutrition.kcal,
        diets: d.tags.diets,
        checkStatus: r.checkStatus,
        errorCount: r.checkErrors.length,
        enabled: r.enabled,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export async function getRecipeView(db: Db, id: number): Promise<RecipeView | null> {
  const { rows, ingsBy, stepsBy, facts } = await loadBulk(db, [id]);
  const r = rows[0];
  if (!r) return null;
  const ings = ingsBy.get(id) ?? [];
  const steps = stepsBy.get(id) ?? [];
  const d = derive(r, ings, steps, facts);
  return {
    ...r,
    ingredients: ings.map((i) => ({
      productId: i.productId,
      productName: facts.get(i.productId)?.name ?? "?",
      gramsPerServing: i.gramsPerServing,
      optional: i.optional,
      note: i.note,
    })),
    steps,
    nutrition: d.nutrition,
    tags: d.tags,
    errors: d.errors,
  };
}

export async function setRecipeEnabled(db: Db, id: number, enabled: boolean): Promise<void> {
  await db.update(recipes).set({ enabled, updatedAt: new Date() }).where(eq(recipes.id, id));
}

/** Product options for the ingredient picker. */
export async function listProductOptions(db: Db): Promise<{ id: number; name: string }[]> {
  return db.select({ id: products.id, name: products.name }).from(products).orderBy(asc(products.name));
}
