"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { setPrice } from "@/db/queries/prices";
import { getPackageProductId } from "@/db/queries/products";
import { recheckRecipes } from "@/db/queries/recipes";
import { parseNumber } from "@/lib/parse-number";
import { requireAdmin } from "@/lib/require-admin";

export type PriceFormState = { error?: string; ok?: boolean; warning?: string };

export async function setPriceAction(_prev: PriceFormState, formData: FormData): Promise<PriceFormState> {
  await requireAdmin();
  const packageId = /^\d+$/.test(String(formData.get("packageId") ?? "")) ? Number(formData.get("packageId")) : NaN;
  const storeRaw = String(formData.get("storeId") ?? "");
  const storeId = storeRaw === "" ? null : /^\d+$/.test(storeRaw) ? Number(storeRaw) : NaN;
  if (Number.isNaN(packageId) || (storeId !== null && Number.isNaN(storeId))) return { error: "Некорректные данные" };

  const raw = String(formData.get("priceSom") ?? "").trim();
  let priceSom: number | null = null;
  if (raw !== "") {
    const n = parseNumber(raw);
    if (n === null) return { error: "Введите число" };
    if (!Number.isInteger(n) || n <= 0) return { error: "Целое число больше 0" };
    priceSom = n;
  }
  try {
    await setPrice(db, { packageId, storeId, priceSom });
  } catch (e) {
    console.error(e);
    return { error: "Не удалось сохранить" };
  }
  let warning: string | undefined;
  try {
    const productId = await getPackageProductId(db, packageId);
    if (productId !== null) await recheckRecipes(db, productId);
  } catch (e) {
    console.error(e);
    warning = "Сохранено, но пересчёт рецептов не удался";
  }
  revalidatePath("/admin/prices");
  return warning ? { ok: true, warning } : { ok: true };
}
