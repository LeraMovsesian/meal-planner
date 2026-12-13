import Link from "next/link";
import { db } from "@/db/client";
import { DEPARTMENTS, DEPARTMENT_LABELS, type Department } from "@/db/enums";
import { listProducts } from "@/db/queries/products";
import { requireAdmin } from "@/lib/require-admin";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string; department?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const department = (DEPARTMENTS as readonly string[]).includes(sp.department ?? "") ? (sp.department as Department) : undefined;
  const items = await listProducts(db, { q: sp.q, department });
  return (
    <main style={{ padding: 24 }}>
      <h1>Продукты</h1>
      <form method="get" style={{ display: "flex", gap: 8, marginBottom: 16, alignItems: "center" }}>
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Поиск по названию" />
        <select name="department" defaultValue={department ?? ""}>
          <option value="">Все отделы</option>
          {DEPARTMENTS.map((d) => <option key={d} value={d}>{DEPARTMENT_LABELS[d]}</option>)}
        </select>
        <button type="submit">Найти</button>
        <Link href="/admin/products/new" style={{ marginLeft: "auto" }}>+ Добавить продукт</Link>
      </form>
      {items.length === 0 ? (
        <p>Ничего не найдено.</p>
      ) : (
        <table cellPadding={6} style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}><th>Название</th><th>Отдел</th><th>Упаковок</th><th>Цена</th></tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} style={{ borderTop: "1px solid #ddd" }}>
                <td><Link href={`/admin/products/${p.id}`}>{p.name}</Link></td>
                <td>{DEPARTMENT_LABELS[p.department]}</td>
                <td>{p.packageCount}</td>
                <td>{p.hasPrice ? "есть" : <span style={{ color: "crimson" }}>нет цены</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
