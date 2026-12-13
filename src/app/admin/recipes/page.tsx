import Link from "next/link";
import { db } from "@/db/client";
import { LABELS, MEAL_TYPES, type MealType } from "@/db/enums";
import { listRecipes } from "@/db/queries/recipes";
import { requireAdmin } from "@/lib/require-admin";
import { toggleRecipeAction } from "./actions";

export const dynamic = "force-dynamic";

type SP = { q?: string; mealType?: string; status?: string; enabled?: string };

export default async function RecipesPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireAdmin();
  const sp = await searchParams;
  const mealType = (MEAL_TYPES as readonly string[]).includes(sp.mealType ?? "") ? (sp.mealType as MealType) : undefined;
  const status = sp.status === "ok" || sp.status === "errors" ? sp.status : undefined;
  const enabled = sp.enabled === "1" ? true : sp.enabled === "0" ? false : undefined;
  const items = await listRecipes(db, { q: sp.q, mealType, status, enabled });
  return (
    <main style={{ padding: 24 }}>
      <h1>Рецепты</h1>
      <form method="get" style={{ display: "flex", gap: 8, marginBottom: 16, alignItems: "center" }}>
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Поиск по названию" />
        <select name="mealType" defaultValue={mealType ?? ""}>
          <option value="">Все приёмы пищи</option>
          {MEAL_TYPES.map((m) => <option key={m} value={m}>{LABELS[m]}</option>)}
        </select>
        <select name="status" defaultValue={status ?? ""}>
          <option value="">Любой статус</option>
          <option value="ok">Без ошибок</option>
          <option value="errors">С ошибками</option>
        </select>
        <select name="enabled" defaultValue={sp.enabled ?? ""}>
          <option value="">Все</option>
          <option value="1">Включённые</option>
          <option value="0">Выключенные</option>
        </select>
        <button type="submit">Найти</button>
        <Link href="/admin/recipes/new" style={{ marginLeft: "auto" }}>+ Добавить рецепт</Link>
      </form>
      {items.length === 0 ? (
        <p>Ничего не найдено.</p>
      ) : (
        <table cellPadding={6} style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}><th>Название</th><th>Приёмы пищи</th><th>Ккал/порция</th><th>Типы питания</th><th>Статус</th><th>Вкл</th></tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid #ddd", opacity: r.enabled ? 1 : 0.5 }}>
                <td><Link href={`/admin/recipes/${r.id}`}>{r.name}</Link></td>
                <td>{r.mealTypes.map((m) => LABELS[m]).join(", ")}</td>
                <td>{r.kcal}</td>
                <td>{r.diets.map((d) => LABELS[d]).join(", ")}</td>
                <td>{r.checkStatus === "ok" ? "✓" : <span style={{ color: "crimson" }}>⚠ {r.errorCount} ошибок</span>}</td>
                <td>
                  <form action={toggleRecipeAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="enabled" value={String(!r.enabled)} />
                    <button type="submit">{r.enabled ? "Выключить" : "Включить"}</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
