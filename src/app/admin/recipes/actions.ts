"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db/client";
import { EQUIPMENT, MEAL_TYPES } from "@/db/enums";
import { saveRecipe, setRecipeEnabled } from "@/db/queries/recipes";
import { parseNumber } from "@/lib/parse-number";
import { requireAdmin } from "@/lib/require-admin";

export type RecipeFormState = { errors?: Record<string, string>; message?: string; ok?: boolean };

function num(raw: FormDataEntryValue | null): number {
  const s = String(raw ?? "").trim();
  return s === "" ? NaN : (parseNumber(s) ?? NaN);
}
function optNum(raw: FormDataEntryValue | null): number | null {
  return String(raw ?? "").trim() === "" ? null : num(raw);
}
function parseId(raw: FormDataEntryValue | null): number | undefined {
  const s = String(raw ?? "");
  return s === "" ? undefined : /^\d+$/.test(s) ? Number(s) : NaN;
}

const intMin = (min: number, msg: string) => z.number({ message: "Введите число" }).int("Целое число").min(min, msg);

const schema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Введите название"),
  cuisine: z.string().trim(),
  mealTypes: z.array(z.enum(MEAL_TYPES)),
  servings: intMin(1, "Не меньше 1"),
  cookedYieldGrams: intMin(0, "Не меньше 0"),
  activeMinutes: intMin(0, "Не меньше 0"),
  totalMinutes: intMin(0, "Не меньше 0"),
  equipmentAll: z.array(z.enum(EQUIPMENT)),
  equipmentAny: z.array(z.enum(EQUIPMENT)),
  kidFriendly: z.boolean(),
  kidMinAge: intMin(0, "Не меньше 0").nullable(),
  fridgeDays: intMin(0, "Не меньше 0"),
  freezable: z.boolean(),
  reheat: z.string().trim(),
  photoUrl: z.string().trim().nullable(),
  sourceUrl: z.string().trim(),
  enabled: z.boolean(),
  ingredients: z.array(
    z.object({
      productId: z.number({ message: "Выберите продукт" }).int().positive("Выберите продукт"),
      gramsPerServing: z.number({ message: "Введите число" }).gt(0, "Больше 0"),
      optional: z.boolean(),
      note: z.string().trim(),
    }),
  ),
  steps: z.array(z.string()),
});

export async function saveRecipeAction(_prev: RecipeFormState, fd: FormData): Promise<RecipeFormState> {
  await requireAdmin();
  const prodIds = fd.getAll("ing_productId");
  const grams = fd.getAll("ing_grams");
  const notes = fd.getAll("ing_note");
  const optionals = new Set(fd.getAll("ing_optional").map(String)); // row indexes
  const rows = prodIds.map((p, i) => ({ p: String(p).trim(), g: String(grams[i] ?? "").trim(), note: String(notes[i] ?? ""), i }));
  // Fully blank rows are dropped; partially filled ones are validated.
  const keptRows = rows.filter((r) => r.p !== "" || r.g !== "" || r.note.trim() !== "");
  const ingredients = keptRows
    .map((r) => ({
      productId: r.p === "" ? NaN : Number(r.p),
      gramsPerServing: r.g === "" ? NaN : (parseNumber(r.g) ?? NaN),
      optional: optionals.has(String(r.i)),
      note: r.note,
    }));
  const steps = fd.getAll("step").map((s) => String(s).trim()).filter((s) => s !== "");
  const parsed = schema.safeParse({
    id: parseId(fd.get("id")),
    name: String(fd.get("name") ?? ""),
    cuisine: String(fd.get("cuisine") ?? ""),
    mealTypes: fd.getAll("mealTypes"),
    servings: num(fd.get("servings")),
    cookedYieldGrams: num(fd.get("cookedYieldGrams")),
    activeMinutes: num(fd.get("activeMinutes")),
    totalMinutes: num(fd.get("totalMinutes")),
    equipmentAll: fd.getAll("equipmentAll"),
    equipmentAny: fd.getAll("equipmentAny"),
    kidFriendly: fd.get("kidFriendly") === "on",
    kidMinAge: optNum(fd.get("kidMinAge")),
    fridgeDays: num(fd.get("fridgeDays")),
    freezable: fd.get("freezable") === "on",
    reheat: String(fd.get("reheat") ?? ""),
    photoUrl: String(fd.get("photoUrl") ?? "").trim() || null,
    sourceUrl: String(fd.get("sourceUrl") ?? ""),
    enabled: fd.get("enabled") === "on",
    ingredients,
    steps,
  });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] === "ingredients" ? "ingredients" : String(issue.path[0]);
      errors[key] ??= key === "ingredients" ? `Ингредиент ${(keptRows[Number(issue.path[1])]?.i ?? Number(issue.path[1])) + 1}: ${issue.message}` : issue.message;
    }
    if (errors.id) return { message: "Некорректный идентификатор рецепта" };
    return { errors };
  }
  let id: number;
  try {
    id = await saveRecipe(db, parsed.data);
  } catch (e) {
    console.error(e);
    return { message: "Не удалось сохранить" };
  }
  revalidatePath("/admin/recipes");
  if (parsed.data.id === undefined) redirect(`/admin/recipes/${id}`);
  revalidatePath(`/admin/recipes/${id}`);
  return { ok: true, message: "Сохранено" };
}

export async function toggleRecipeAction(fd: FormData): Promise<void> {
  await requireAdmin();
  const id = parseId(fd.get("id"));
  if (id === undefined || Number.isNaN(id)) return;
  await setRecipeEnabled(db, id, fd.get("enabled") === "true");
  revalidatePath("/admin/recipes");
  revalidatePath(`/admin/recipes/${id}`);
}
