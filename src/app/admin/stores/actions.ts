"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { upsertStore } from "@/db/queries/stores";
import { parseNumber } from "@/lib/parse-number";
import { requireAdmin } from "@/lib/require-admin";

export type StoreFormState = { errors?: Record<string, string>; message?: string; ok?: boolean };

const schema = z.object({
  code: z.string().regex(/^[a-z0-9_]+$/, "Только латиница в нижнем регистре, цифры и _"),
  name: z.string().trim().min(1, "Введите название"),
  priceMultiplier: z.number({ message: "Введите число" }).min(0.5, "От 0.5 до 2.0").max(2, "От 0.5 до 2.0"),
  sortOrder: z.number({ message: "Введите число" }).int("Целое число").min(0, "Не меньше 0"),
});

export async function saveStoreAction(_prev: StoreFormState, formData: FormData): Promise<StoreFormState> {
  await requireAdmin();
  const idRaw = String(formData.get("id") ?? "");
  const parsed = schema.safeParse({
    code: String(formData.get("code") ?? "").trim(),
    name: String(formData.get("name") ?? ""),
    priceMultiplier: parseNumber(String(formData.get("priceMultiplier") ?? "")) ?? undefined,
    sortOrder: parseNumber(String(formData.get("sortOrder") ?? "")) ?? undefined,
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { errors };
  }
  try {
    await upsertStore(db, {
      ...parsed.data,
      id: idRaw ? Number(idRaw) : undefined,
      active: formData.get("active") === "on",
    });
  } catch (e) {
    const code = (e as { code?: string; cause?: { code?: string } }).code ?? (e as { cause?: { code?: string } }).cause?.code;
    if (code === "23505") return { errors: { code: "Магазин с таким кодом уже есть" } };
    console.error(e);
    return { message: "Не удалось сохранить" };
  }
  revalidatePath("/admin/stores");
  return { ok: true, message: idRaw ? "Сохранено" : "Магазин добавлен" };
}
