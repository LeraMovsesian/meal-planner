import { db } from "@/db/client";
import { priceGrid } from "@/db/queries/prices";
import { requireAdmin } from "@/lib/require-admin";
import PriceCellForm from "./PriceCellForm";

export const dynamic = "force-dynamic";

export default async function PricesPage({ searchParams }: { searchParams: Promise<{ stale?: string }> }) {
  await requireAdmin();
  const onlyStale = (await searchParams).stale === "1";
  const grid = await priceGrid(db);
  const rows = onlyStale ? grid.filter((r) => r.base.stale || r.cells.some((c) => c.stale)) : grid;
  const stores = grid[0]?.cells ?? [];
  return (
    <main style={{ padding: 24 }}>
      <h1>Цены</h1>
      <p>
        Серым — цена, рассчитанная от базовой по коэффициенту магазина; чтобы задать свою, введите значение.
        Жёлтым — цена старше 30 дней. Пустое поле удаляет цену.
      </p>
      <p>
        <a href={onlyStale ? "/admin/prices" : "/admin/prices?stale=1"}>
          {onlyStale ? "Показать все" : "Только устаревшие"}
        </a>
      </p>
      {rows.length === 0 ? (
        <p>{onlyStale ? "Устаревших цен нет." : "Нет упаковок. Добавьте их в карточке продукта."}</p>
      ) : (
        <table cellPadding={4} style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th>Продукт</th><th>Упаковка</th><th>Базовая</th>
              {stores.map((s) => <th key={s.storeId}>{s.storeName}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.packageId} style={{ borderTop: "1px solid #ddd" }}>
                <td>{r.productName}</td>
                <td>{r.packageLabel}</td>
                <td>
                  <PriceCellForm packageId={r.packageId} storeId={null} value={r.base.priceSom} derived={null} stale={r.base.stale} />
                </td>
                {r.cells.map((c) => (
                  <td key={c.storeId}>
                    <PriceCellForm
                      packageId={r.packageId}
                      storeId={c.storeId}
                      value={c.source === "store" ? c.priceSom : null}
                      derived={c.source === "base" ? c.priceSom : null}
                      stale={c.stale}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
