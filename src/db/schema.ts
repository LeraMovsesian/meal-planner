import { sql } from "drizzle-orm";
import {
  boolean, index, integer, jsonb, numeric, pgEnum, pgTable, serial, text, timestamp, unique,
} from "drizzle-orm/pg-core";
import { DEPARTMENTS, ORIGINS, UNITS } from "./enums";

export const departmentEnum = pgEnum("department", DEPARTMENTS);
export const unitEnum = pgEnum("unit", UNITS);
export const originEnum = pgEnum("origin", ORIGINS);

const num = (name: string, precision: number, scale: number) => numeric(name, { precision, scale, mode: "number" });
const textArray = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);

export const stores = pgTable("stores", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  priceMultiplier: num("price_multiplier", 4, 2).notNull().default(1.0),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
  priceSource: text("price_source").notNull().default("multiplier"),
  note: text("note").notNull().default(""),
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  department: departmentEnum("department").notNull(),
  unit: unitEnum("unit").notNull(),
  kcal: num("kcal", 6, 2),
  protein: num("protein", 6, 2),
  fat: num("fat", 6, 2),
  carbs: num("carbs", 6, 2),
  fiber: num("fiber", 6, 2),
  gramsPerPiece: num("grams_per_piece", 7, 2),
  edibleShare: num("edible_share", 3, 2).notNull().default(1.0),
  origin: originEnum("origin").notNull(),
  allergens: textArray("allergens"),
  dislikeTags: textArray("dislike_tags"),
  containsPork: boolean("contains_pork").notNull().default(false),
  containsAlcohol: boolean("contains_alcohol").notNull().default(false),
  pregnancyUnsafe: boolean("pregnancy_unsafe").notNull().default(false),
  isStaple: boolean("is_staple").notNull().default(false),
  nutritionSource: text("nutrition_source").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const packages = pgTable("packages", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  label: text("label").notNull(),
  amount: num("amount", 8, 2).notNull(),
  isLoose: boolean("is_loose").notNull().default(false),
  step: num("step", 6, 2),
});

export const prices = pgTable(
  "prices",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id").notNull().references(() => packages.id, { onDelete: "cascade" }),
    storeId: integer("store_id").references(() => stores.id),
    priceSom: integer("price_som").notNull(),
    source: text("source").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("prices_package_store_unique").on(t.packageId, t.storeId).nullsNotDistinct()],
);

export const recipes = pgTable("recipes", {
  id: serial("id").primaryKey(),
  slug: text("slug").unique(),
  name: text("name").notNull(),
  cuisine: text("cuisine").notNull().default(""),
  mealTypes: textArray("meal_types"),
  servings: integer("servings").notNull().default(1),
  cookedYieldGrams: integer("cooked_yield_grams").notNull().default(0),
  activeMinutes: integer("active_minutes").notNull().default(0),
  totalMinutes: integer("total_minutes").notNull().default(0),
  equipmentAll: textArray("equipment_all"),
  equipmentAny: textArray("equipment_any"),
  kidFriendly: boolean("kid_friendly").notNull().default(false),
  kidMinAge: integer("kid_min_age"),
  fridgeDays: integer("fridge_days").notNull().default(0),
  freezable: boolean("freezable").notNull().default(false),
  reheat: text("reheat").notNull().default(""),
  photoUrl: text("photo_url"),
  sourceUrl: text("source_url").notNull().default(""),
  enabled: boolean("enabled").notNull().default(true),
  checkStatus: text("check_status", { enum: ["ok", "errors"] }).notNull().default("ok"),
  checkErrors: textArray("check_errors"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const recipeIngredients = pgTable(
  "recipe_ingredients",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
    productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    gramsPerServing: num("grams_per_serving", 7, 2).notNull(),
    optional: boolean("optional").notNull().default(false),
    note: text("note").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("recipe_ingredients_recipe_idx").on(t.recipeId), index("recipe_ingredients_product_idx").on(t.productId)],
);

export const recipeSteps = pgTable("recipe_steps", {
  id: serial("id").primaryKey(),
  recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  text: text("text").notNull(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});
