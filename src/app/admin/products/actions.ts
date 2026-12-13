"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { ALLERGENS, DEPARTMENTS, DISLIKES, ORIGINS, UNITS } from "@/db/enums";
import { deletePackage, deleteProduct, getPackageProductId, savePackage, saveProduct } from "@/db/queries/products";
import { recheckRecipes } from "@/db/queries/recipes";
import { parseNumber } from "@/lib/parse-number";
import { requireAdmin } from "@/lib/require-admin";

export type FormState = { errors?: Record<string, string>; message?: string; warning?: string; ok?: boolean };

function collectErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0])] ??= issue.message;
  return errors;
}

const RECHECK_WARNING = "Сохранено, но пересчёт рецептов не удался";

/** Recheck after a successful write; a failure is logged and must not mask the saved data. */
async function safeRecheck(productId: number): Promise<boolean> {
  try {
    await recheckRecipes(db, productId);
    return true;
  } catch (e) {
    console.error(e);
    return false;
  }
}

function pgCode(e: unknown): string | undefined {
  return (e as { code?: string }).code ?? (e as { cause?: { code?: string } }).cause?.code;
}

/** Empty string -> null, otherwise parseNumber (invalid -> NaN so zod reports it). */
function optNum(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").trim();
  if (s === "") return null;
  return parseNumber(s) ?? NaN;
}
function reqNum(raw: FormDataEntryValue | null): number {
  const s = String(raw ?? "").trim();
  return s === "" ? NaN : (parseNumber(s) ?? NaN);
}
function parseId(raw: FormDataEntryValue | null): number | undefined | typeof NaN {
  const s = String(raw ?? "");
  return s === "" ? undefined : /^\d+$/.test(s) ? Number(s) : NaN;
}

const nutrient = z.number({ message: "Введите число" }).min(0, "Не меньше 0").nullable();

const productSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Введите название"),
  department: z.enum(DEPARTMENTS, { message: "Выберите отдел" }),
  unit: z.enum(UNITS, { message: "Выберите единицу" }),
  kcal: nutrient,
  protein: nutrient,
  fat: nutrient,
  carbs: nutrient,
  fiber: nutrient,
  gramsPerPiece: z.number({ message: "Введите число" }).gt(0, "Больше 0").nullable(),
  edibleShare: z.number({ message: "Введите число" }).gt(0, "От 0 (не включая) до 1").max(1, "От 0 (не включая) до 1"),
  origin: z.enum(ORIGINS, { message: "Выберите происхождение" }),
  allergens: z.array(z.enum(ALLERGENS)),
  dislikeTags: z.array(z.enum(DISLIKES)),
  containsPork: z.boolean(),
  containsAlcohol: z.boolean(),
  pregnancyUnsafe: z.boolean(),
  isStaple: z.boolean(),
  nutritionSource: z.string().trim(),
});

export async function saveProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = productSchema.safeParse({
    id: parseId(formData.get("id")),
    name: String(formData.get("name") ?? ""),
    department: formData.get("department"),
    unit: formData.get("unit"),
    kcal: optNum(formData.get("kcal")),
    protein: optNum(formData.get("protein")),
    fat: optNum(formData.get("fat")),
    carbs: optNum(formData.get("carbs")),
    fiber: optNum(formData.get("fiber")),
    gramsPerPiece: optNum(formData.get("gramsPerPiece")),
    edibleShare: reqNum(formData.get("edibleShare")),
    origin: formData.get("origin"),
    allergens: formData.getAll("allergens"),
    dislikeTags: formData.getAll("dislikeTags"),
    containsPork: formData.get("containsPork") === "on",
    containsAlcohol: formData.get("containsAlcohol") === "on",
    pregnancyUnsafe: formData.get("pregnancyUnsafe") === "on",
    isStaple: formData.get("isStaple") === "on",
    nutritionSource: String(formData.get("nutritionSource") ?? ""),
  });
  if (!parsed.success) {
    const errors = collectErrors(parsed.error);
    if (errors.id) return { message: "Некорректный идентификатор продукта" };
    return { errors };
  }
  let id: number;
  try {
    id = await saveProduct(db, parsed.data);
  } catch (e) {
    if (pgCode(e) === "23505") return { errors: { name: "Продукт с таким названием уже есть" } };
    console.error(e);
    return { message: "Не удалось сохранить" };
  }
  const recheckFailed = !(await safeRecheck(id));
  revalidatePath("/admin/products");
  if (parsed.data.id === undefined) redirect(`/admin/products/${id}`);
  revalidatePath(`/admin/products/${id}`);
  return recheckFailed ? { ok: true, warning: RECHECK_WARNING } : { ok: true, message: "Сохранено" };
}

export type DeleteState = { message?: string; usedIn?: string[] };

export async function deleteProductAction(_prev: DeleteState, formData: FormData): Promise<DeleteState> {
  await requireAdmin();
  const id = parseId(formData.get("id"));
  if (id === undefined || Number.isNaN(id)) return { message: "Некорректный идентификатор продукта" };
  const res = await deleteProduct(db, id);
  if (!res.ok) return { usedIn: res.usedIn, message: `Используется в рецептах: ${res.usedIn.join(", ")}` };
  revalidatePath("/admin/products");
  redirect("/admin/products");
}

const packageSchema = z.object({
  id: z.number().int().positive().optional(),
  productId: z.number().int().positive(),
  label: z.string().trim().min(1, "Введите название упаковки"),
  amount: z.number({ message: "Введите число" }).gt(0, "Больше 0"),
  isLoose: z.boolean(),
  step: z.number({ message: "Введите число" }).gt(0, "Больше 0").nullable(),
});

export async function savePackageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = packageSchema.safeParse({
    id: parseId(formData.get("id")),
    productId: parseId(formData.get("productId")),
    label: String(formData.get("label") ?? ""),
    amount: reqNum(formData.get("amount")),
    isLoose: formData.get("isLoose") === "on",
    step: optNum(formData.get("step")),
  });
  if (!parsed.success) {
    const errors = collectErrors(parsed.error);
    if (errors.id || errors.productId) return { message: "Некорректный идентификатор" };
    return { errors };
  }
  try {
    await savePackage(db, parsed.data);
  } catch (e) {
    console.error(e);
    return { message: "Не удалось сохранить" };
  }
  const recheckFailed = !(await safeRecheck(parsed.data.productId));
  revalidatePath(`/admin/products/${parsed.data.productId}`);
  revalidatePath("/admin/prices");
  const message = parsed.data.id !== undefined ? "Сохранено" : "Упаковка добавлена";
  return recheckFailed ? { ok: true, warning: RECHECK_WARNING } : { ok: true, message };
}

export async function deletePackageAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = parseId(formData.get("id"));
  const productId = parseId(formData.get("productId"));
  if (id === undefined || Number.isNaN(id)) return;
  const ownerId = await getPackageProductId(db, id);
  await deletePackage(db, id);
  if (ownerId !== null) await safeRecheck(ownerId);
  if (typeof productId === "number" && !Number.isNaN(productId)) revalidatePath(`/admin/products/${productId}`);
  revalidatePath("/admin/prices");
}
