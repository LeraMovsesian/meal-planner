import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { getDb, closeAll, type Db } from "@/db/client";

export async function setupTestDb(): Promise<Db> {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set");
  const db = getDb(url);
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}

export async function resetTestDb(db: Db): Promise<void> {
  await db.execute(sql`TRUNCATE TABLE recipe_steps, recipe_ingredients, recipes, prices, packages, products, stores, settings RESTART IDENTITY CASCADE`);
}

export async function closeTestDb(): Promise<void> {
  await closeAll();
}
