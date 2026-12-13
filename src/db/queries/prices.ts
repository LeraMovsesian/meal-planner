import { and, asc, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { packages, prices, products } from "@/db/schema";
import { isStale, resolvePrice, type PriceRow } from "@/domain/pricing";
import { listStores } from "./stores";

export type PriceCell = { priceSom: number | null; source: "store" | "base" | null; stale: boolean };
export type PriceGridRow = {
  packageId: number;
  productId: number;
  productName: string;
  packageLabel: string;
  /** Base price (no store); source is 'base' when set. */
  base: PriceCell;
  /** One cell per active store, in listStores order. */
  cells: (PriceCell & { storeId: number; storeCode: string; storeName: string })[];
};

export async function priceGrid(db: Db, now: Date = new Date()): Promise<PriceGridRow[]> {
  const activeStores = (await listStores(db)).filter((s) => s.active);
  const pkgs = await db
    .select({ packageId: packages.id, productId: products.id, productName: products.name, packageLabel: packages.label })
    .from(packages)
    .innerJoin(products, eq(products.id, packages.productId))
    .orderBy(asc(products.name), asc(packages.label), asc(packages.id));
  const priceRows: PriceRow[] = await db
    .select({ packageId: prices.packageId, storeId: prices.storeId, priceSom: prices.priceSom, updatedAt: prices.updatedAt })
    .from(prices);

  return pkgs.map((p) => {
    const base = priceRows.find((r) => r.packageId === p.packageId && r.storeId === null);
    return {
      ...p,
      base: base
        ? { priceSom: base.priceSom, source: "base", stale: isStale(base.updatedAt, now) }
        : { priceSom: null, source: null, stale: false },
      cells: activeStores.map((s) => {
        const resolved = resolvePrice(p.packageId, s, priceRows);
        if (!resolved) return { storeId: s.id, storeCode: s.code, storeName: s.name, priceSom: null, source: null, stale: false };
        const row = resolved.source === "store"
          ? priceRows.find((r) => r.packageId === p.packageId && r.storeId === s.id)
          : base;
        return {
          storeId: s.id, storeCode: s.code, storeName: s.name,
          priceSom: resolved.priceSom, source: resolved.source, stale: row ? isStale(row.updatedAt, now) : false,
        };
      }),
    };
  });
}

export async function setPrice(
  db: Db,
  input: { packageId: number; storeId: number | null; priceSom: number | null; source?: string; updatedAt?: Date },
): Promise<void> {
  const { packageId, storeId, priceSom, source = "", updatedAt = new Date() } = input;
  if (priceSom !== null && (!Number.isInteger(priceSom) || priceSom <= 0)) {
    throw new Error("priceSom must be a positive integer or null");
  }
  const where = and(eq(prices.packageId, packageId), storeId === null ? isNull(prices.storeId) : eq(prices.storeId, storeId));
  if (priceSom === null) {
    await db.delete(prices).where(where);
    return;
  }
  await db
    .insert(prices)
    .values({ packageId, storeId, priceSom, source, updatedAt })
    .onConflictDoUpdate({ target: [prices.packageId, prices.storeId], set: { priceSom, source, updatedAt } });
}
