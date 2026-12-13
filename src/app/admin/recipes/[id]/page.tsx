import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { LABELS } from "@/db/enums";
import { getRecipeView, listProductOptions } from "@/db/queries/recipes";
import { requireAdmin } from "@/lib/require-admin";
import { RecipeForm } from "../RecipeForm";

export const dynamic = "force-dynamic";

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id: idRaw } = await params;
  const products = await listProductOptions(db);
  if (idRaw === "new") {
    return (
      <main style={{ padding: 24 }}>
        <p><Link href="/admin/recipes">← Рецепты</Link></p>
        <h1>Новый рецепт</h1>
        <RecipeForm products={products} />
      </main>
    );
  }
  if (!/^\d+$/.test(idRaw)) notFound();
  const v = await getRecipeView(db, Number(idRaw));
  if (!v) notFound();
  const n = v.nutrition;
  return (
    <main style={{ padding: 24 }}>
      <p><Link href="/admin/recipes">← Рецепты</Link></p>
      <h1>{v.name}</h1>
      <p>Slug: <code>{v.slug ?? "—"}</code></p>
      <div style={{ display: "flex", gap: 32, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 640px" }}>
          <RecipeForm
            products={products}
            recipe={{
              ...v,
              mealTypes: v.mealTypes,
              ingredients: v.ingredients,
            }}
          />
        </div>
        <aside style={{ flex: "0 0 280px", border: "1px solid #ccc", padding: 16 }}>
          <h2 style={{ marginTop: 0 }}>Итог (по сохранённому)</h2>
          <p>
            На порцию: <b>{n.kcal} ккал</b><br />
            Б {n.protein} · Ж {n.fat} · У {n.carbs} · Клетчатка {n.fiber}
          </p>
          <p>Типы питания: {v.tags.diets.map((d) => LABELS[d]).join(", ") || "—"}</p>
          <p>Аллергены: {v.tags.allergens.map((a) => LABELS[a]).join(", ") || "нет"}</p>
          <p>Не любят: {v.tags.dislikes.map((a) => LABELS[a]).join(", ") || "нет"}</p>
          <p>Беременным: {v.tags.pregnancySafe ? "можно" : "нельзя"}</p>
          <h3>Проверка</h3>
          {v.errors.length === 0 ? (
            <p style={{ color: "green" }}>✓ Ошибок нет</p>
          ) : (
            <ul style={{ color: "crimson", paddingLeft: 18 }}>
              {v.errors.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
        </aside>
      </div>
    </main>
  );
}
