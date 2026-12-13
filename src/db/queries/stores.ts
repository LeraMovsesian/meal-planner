import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { stores } from "@/db/schema";

export type Store = typeof stores.$inferSelect;
export type StoreInput = {
  id?: number;
  code: string;
  name: string;
  priceMultiplier: number;
  sortOrder: number;
  active: boolean;
  priceSource?: string;
  note?: string;
};

export async function listStores(db: Db): Promise<Store[]> {
  return db.select().from(stores).orderBy(stores.sortOrder, stores.id);
}

export async function upsertStore(db: Db, input: StoreInput): Promise<Store> {
  const { id, ...values } = input;
  if (id === undefined) {
    const [row] = await db.insert(stores).values(values).returning();
    return row;
  }
  // `code` is immutable after creation: prices and other data refer to it.
  const updatable = { name: values.name, priceMultiplier: values.priceMultiplier, sortOrder: values.sortOrder, active: values.active, priceSource: values.priceSource, note: values.note };
  const [row] = await db.update(stores).set(updatable).where(eq(stores.id, id)).returning();
  if (!row) throw new Error(`Store ${id} not found`);
  return row;
}
