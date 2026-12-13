"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { CHILD_AGE_KEYS, setSetting } from "@/db/queries/settings";
import { parseNumber } from "@/lib/parse-number";
import { requireAdmin } from "@/lib/require-admin";

export type SettingsFormState = { errors?: Record<string, string>; message?: string; ok?: boolean };

function collect(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

const promoSchema = z.object({
  enabled: z.boolean(),
  badge: z.string().trim().max(80, "Не длиннее 80 символов"),
  title: z.string().trim().min(1, "Введите заголовок").max(120, "Не длиннее 120 символов"),
  text: z.string().trim().max(300, "Не длиннее 300 символов"),
});

export async function savePromoAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  await requireAdmin();
  const parsed = promoSchema.safeParse({
    enabled: formData.get("enabled") === "on",
    badge: String(formData.get("badge") ?? ""),
    title: String(formData.get("title") ?? ""),
    text: String(formData.get("text") ?? ""),
  });
  if (!parsed.success) return { errors: collect(parsed.error) };
  await setSetting(db, "promoBanner", parsed.data);
  revalidatePath("/admin/settings");
  return { ok: true, message: "Сохранено" };
}

const coefSchema = z.number({ message: "Введите число" }).min(0.1, "От 0.1 до 1.0").max(1, "От 0.1 до 1.0");

export async function saveCoefficientsAction(_prev: SettingsFormState, formData: FormData): Promise<SettingsFormState> {
  await requireAdmin();
  const errors: Record<string, string> = {};
  const values: Record<string, number> = {};
  for (const key of CHILD_AGE_KEYS) {
    const r = coefSchema.safeParse(parseNumber(String(formData.get(key) ?? "")) ?? undefined);
    if (r.success) values[key] = r.data;
    else errors[key] = r.error.issues[0].message;
  }
  if (Object.keys(errors).length > 0) return { errors };
  await setSetting(db, "childCoefficients", values as Record<(typeof CHILD_AGE_KEYS)[number], number>);
  revalidatePath("/admin/settings");
  return { ok: true, message: "Сохранено" };
}
