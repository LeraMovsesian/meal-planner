import { z } from "zod";
import { ALLERGENS, CUISINES, DEPARTMENTS, DISLIKES, EQUIPMENT, MEAL_TYPES, ORIGINS, UNITS } from "@/db/enums";

export const PRICE_SOURCES = ["globus-online", "glovo", "estimate"] as const;
export const STORE_PRICE_SOURCES = ["site", "glovo", "multiplier"] as const;
export const PRICES_HEADER = ["product", "package", "store", "price_som", "date", "source"] as const;

const nonNeg = z.number().min(0);
const posInt = z.number().int().positive();
const nonNegInt = z.number().int().min(0);

// NOTE: key order in every object below is the canonical file order (see serialize.ts).

export const StoreSchema = z.strictObject({
  code: z.string().min(1),
  name: z.string().min(1),
  priceMultiplier: z.number().positive(),
  sortOrder: z.number().int(),
  priceSource: z.enum(STORE_PRICE_SOURCES),
  note: z.string(),
});

export const PackageSchema = z.strictObject({
  label: z.string().min(1),
  amount: z.number().positive(),
  isLoose: z.boolean(),
  step: z.number().positive().nullable(),
});

export const ProductSchema = z.strictObject({
  name: z.string().min(1),
  unit: z.enum(UNITS),
  kcal: nonNeg,
  protein: nonNeg,
  fat: nonNeg,
  carbs: nonNeg,
  fiber: nonNeg,
  gramsPerPiece: z.number().positive().nullable(),
  edibleShare: z.number().gt(0).max(1),
  origin: z.enum(ORIGINS),
  allergens: z.array(z.enum(ALLERGENS)),
  dislikeTags: z.array(z.enum(DISLIKES)),
  containsPork: z.boolean(),
  containsAlcohol: z.boolean(),
  pregnancyUnsafe: z.boolean(),
  isStaple: z.boolean(),
  nutritionSource: z.string().min(1),
  packages: z.array(PackageSchema).min(1),
});

export const IngredientSchema = z.strictObject({
  product: z.string().min(1),
  grams: z.number().positive(),
  optional: z.literal(true).optional(),
  note: z.string().min(1).optional(),
});

export const RecipeSchema = z.strictObject({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug: только a-z, 0-9 и «-»"),
  name: z.string().min(1),
  cuisine: z.enum(CUISINES),
  mealTypes: z.array(z.enum(MEAL_TYPES)).min(1),
  servings: posInt,
  cookedYieldGrams: z.number().positive(),
  activeMinutes: nonNegInt,
  totalMinutes: nonNegInt,
  equipmentAll: z.array(z.enum(EQUIPMENT)),
  equipmentAny: z.array(z.enum(EQUIPMENT)),
  kidFriendly: z.boolean(),
  kidMinAge: nonNegInt.nullable(),
  fridgeDays: nonNegInt,
  freezable: z.boolean(),
  reheat: z.string(),
  sourceUrl: z.string(),
  enabled: z.boolean(),
  ingredients: z.array(IngredientSchema).min(1),
  steps: z.array(z.string().min(1)).min(1),
});

export const StoreFileSchema = z.array(StoreSchema);
export const ProductFileSchema = z.array(ProductSchema);

export type StoreFile = z.infer<typeof StoreFileSchema>;
export type PackageFile = z.infer<typeof PackageSchema>;
export type ProductFile = z.infer<typeof ProductFileSchema>;
export type ProductEntry = z.infer<typeof ProductSchema>;
export type RecipeFile = z.infer<typeof RecipeSchema>;
export type IngredientFile = z.infer<typeof IngredientSchema>;

export interface PriceRow {
  product: string;
  package: string;
  /** Store code; empty string means the base price. */
  store: string;
  priceSom: number;
  /** YYYY-MM-DD */
  date: string;
  source: (typeof PRICE_SOURCES)[number];
}

export type Catalog = {
  stores: StoreFile;
  products: (ProductEntry & { department: (typeof DEPARTMENTS)[number] })[];
  prices: PriceRow[];
  recipes: RecipeFile[];
};
