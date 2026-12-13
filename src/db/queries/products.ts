import { and, asc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import type { Allergen, Department, Dislike } from "@/db/enums";
import { packages, prices, products, recipeIngredients, recipes, stores } from "@/db/schema";
import type { ProductFacts } from "@/domain/recipe";

export type Product = typeof products.$inferSelect;
export type Package = typeof packages.$inferSelect;
export type ProductWithPackages = Product & { packages: Package[] };
export type ProductListItem = { id: number; name: string; department: Department; packageCount: number; hasPrice: boolean };

export type ProductInput = Omit<typeof products.$inferInsert, "id" | "updatedAt" | "allergens" | "dislikeTags"> & {
  id?: number;
  allergens: Allergen[];
  dislikeTags: Dislike[];
};
export type PackageInput = { id?: number; productId: number; label: string; amount: number; isLoose: boolean; step: number | null };

export async function listProducts(db: Db, filter: { q?: string; department?: Department } = {}): Promise<ProductListItem[]> {
  const conds = [];
  const q = filter.q?.trim();
  if (q) conds.push(ilike(products.name, `%${q.replace(/[\\%_]/g, "\\$&")}%`));
  if (filter.department) conds.push(eq(products.department, filter.department));
  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      department: products.department,
      packageCount: sql<number>`count(distinct ${packages.id})::int`,
      priceCount: sql<number>`count(${prices.id}) filter (where ${prices.storeId} is null or ${stores.active})::int`,
    })
    .from(products)
    .leftJoin(packages, eq(packages.productId, products.id))
    .leftJoin(prices, eq(prices.packageId, packages.id))
    .leftJoin(stores, eq(stores.id, prices.storeId))
    .where(conds.length ? and(...conds) : undefined)
    .groupBy(products.id)
    .orderBy(asc(products.name));
  return rows.map(({ priceCount, ...r }) => ({ ...r, hasPrice: priceCount > 0 }));
}

export async function getProduct(db: Db, id: number): Promise<ProductWithPackages | null> {
  const [p] = await db.select().from(products).where(eq(products.id, id));
  if (!p) return null;
  const pk = await db.select().from(packages).where(eq(packages.productId, id)).orderBy(asc(packages.id));
  return { ...p, packages: pk };
}

export async function saveProduct(db: Db, input: ProductInput): Promise<number> {
  const { id, ...values } = input;
  const now = new Date();
  if (id === undefined) {
    const [row] = await db.insert(products).values({ ...values, updatedAt: now }).returning({ id: products.id });
    return row.id;
  }
  const [row] = await db.update(products).set({ ...values, updatedAt: now }).where(eq(products.id, id)).returning({ id: products.id });
  if (!row) throw new Error(`Product ${id} not found`);
  return row.id;
}

export async function deleteProduct(db: Db, id: number): Promise<{ ok: true } | { ok: false; usedIn: string[] }> {
  return db.transaction(async (tx) => {
    // Lock the product row so a concurrent recipe edit cannot slip in between check and delete.
    await tx.execute(sql`SELECT id FROM products WHERE id = ${id} FOR UPDATE`);
    const used = await tx
      .selectDistinct({ name: recipes.name })
      .from(recipeIngredients)
      .innerJoin(recipes, eq(recipes.id, recipeIngredients.recipeId))
      .where(eq(recipeIngredients.productId, id));
    if (used.length > 0) return { ok: false as const, usedIn: used.map((r) => r.name).sort((a, b) => a.localeCompare(b, "ru")) };
    await tx.delete(packages).where(eq(packages.productId, id)); // prices cascade
    await tx.delete(products).where(eq(products.id, id));
    return { ok: true as const };
  });
}

export async function savePackage(db: Db, input: PackageInput): Promise<number> {
  const { id, ...values } = input;
  if (id === undefined) {
    const [row] = await db.insert(packages).values(values).returning({ id: packages.id });
    return row.id;
  }
  const [row] = await db.update(packages).set(values).where(eq(packages.id, id)).returning({ id: packages.id });
  if (!row) throw new Error(`Package ${id} not found`);
  return row.id;
}

export async function deletePackage(db: Db, id: number): Promise<void> {
  await db.delete(packages).where(eq(packages.id, id)); // prices cascade
}

export async function getProductFacts(db: Db, ids: number[]): Promise<ProductFacts[]> {
  if (ids.length === 0) return [];
  const rows = await db.select().from(products).where(inArray(products.id, ids));
  const priced = await db
    .selectDistinct({ productId: packages.productId })
    .from(prices)
    .innerJoin(packages, eq(packages.id, prices.packageId))
    .leftJoin(stores, eq(stores.id, prices.storeId))
    // Only base prices and prices of active stores count as "has a price".
    .where(and(inArray(packages.productId, ids), or(isNull(prices.storeId), eq(stores.active, true))));
  const pricedSet = new Set(priced.map((r) => r.productId));
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    unit: p.unit,
    kcal: p.kcal,
    protein: p.protein,
    fat: p.fat,
    carbs: p.carbs,
    fiber: p.fiber,
    gramsPerPiece: p.gramsPerPiece,
    edibleShare: p.edibleShare,
    origin: p.origin,
    allergens: p.allergens as Allergen[],
    dislikeTags: p.dislikeTags as Dislike[],
    containsPork: p.containsPork,
    containsAlcohol: p.containsAlcohol,
    pregnancyUnsafe: p.pregnancyUnsafe,
    isStaple: p.isStaple,
    hasAnyPrice: pricedSet.has(p.id),
  }));
}

export async function getPackageProductId(db: Db, packageId: number): Promise<number | null> {
  const [row] = await db.select({ productId: packages.productId }).from(packages).where(eq(packages.id, packageId));
  return row?.productId ?? null;
}
