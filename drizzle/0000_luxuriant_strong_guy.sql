CREATE TYPE "public"."department" AS ENUM('meat', 'fish', 'dairy', 'vegetables', 'fruits', 'grocery', 'bakery', 'frozen', 'spices', 'other');--> statement-breakpoint
CREATE TYPE "public"."origin" AS ENUM('meat', 'poultry', 'fish', 'seafood', 'dairy', 'egg', 'honey', 'plant');--> statement-breakpoint
CREATE TYPE "public"."unit" AS ENUM('g', 'ml', 'pcs');--> statement-breakpoint
CREATE TABLE "packages" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" integer NOT NULL,
	"label" text NOT NULL,
	"amount" numeric(8, 2) NOT NULL,
	"is_loose" boolean DEFAULT false NOT NULL,
	"step" numeric(6, 2)
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"store_id" integer,
	"price_som" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prices_package_store_unique" UNIQUE NULLS NOT DISTINCT("package_id","store_id")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"department" "department" NOT NULL,
	"unit" "unit" NOT NULL,
	"kcal" numeric(6, 2),
	"protein" numeric(6, 2),
	"fat" numeric(6, 2),
	"carbs" numeric(6, 2),
	"fiber" numeric(6, 2),
	"grams_per_piece" numeric(7, 2),
	"edible_share" numeric(3, 2) DEFAULT 1 NOT NULL,
	"origin" "origin" NOT NULL,
	"allergens" text[] DEFAULT '{}'::text[] NOT NULL,
	"dislike_tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"contains_pork" boolean DEFAULT false NOT NULL,
	"contains_alcohol" boolean DEFAULT false NOT NULL,
	"pregnancy_unsafe" boolean DEFAULT false NOT NULL,
	"is_staple" boolean DEFAULT false NOT NULL,
	"nutrition_source" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "recipe_ingredients" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipe_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"grams_per_serving" numeric(7, 2) NOT NULL,
	"optional" boolean DEFAULT false NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_steps" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipe_id" integer NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"cuisine" text DEFAULT '' NOT NULL,
	"meal_types" text[] DEFAULT '{}'::text[] NOT NULL,
	"servings" integer DEFAULT 1 NOT NULL,
	"cooked_yield_grams" integer DEFAULT 0 NOT NULL,
	"active_minutes" integer DEFAULT 0 NOT NULL,
	"total_minutes" integer DEFAULT 0 NOT NULL,
	"equipment_all" text[] DEFAULT '{}'::text[] NOT NULL,
	"equipment_any" text[] DEFAULT '{}'::text[] NOT NULL,
	"kid_friendly" boolean DEFAULT false NOT NULL,
	"kid_min_age" integer,
	"fridge_days" integer DEFAULT 0 NOT NULL,
	"freezable" boolean DEFAULT false NOT NULL,
	"reheat" text DEFAULT '' NOT NULL,
	"photo_url" text,
	"source_url" text DEFAULT '' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"check_status" text DEFAULT 'ok' NOT NULL,
	"check_errors" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stores" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"price_multiplier" numeric(4, 2) DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "stores_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "packages" ADD CONSTRAINT "packages_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_package_id_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_ingredients" ADD CONSTRAINT "recipe_ingredients_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_steps" ADD CONSTRAINT "recipe_steps_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_ingredients_recipe_idx" ON "recipe_ingredients" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_ingredients_product_idx" ON "recipe_ingredients" USING btree ("product_id");