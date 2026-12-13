import { db } from "@/db/client";
import { listStores } from "@/db/queries/stores";
import { requireAdmin } from "@/lib/require-admin";
import StoreForm from "./StoreForm";

export const dynamic = "force-dynamic";

export default async function StoresPage() {
  await requireAdmin();
  const stores = await listStores(db);
  return (
    <main style={{ padding: 24 }}>
      <h1>Магазины</h1>
      <p>Магазины нельзя удалять (на них ссылаются цены) — отключайте флагом «Активен».</p>
      {stores.map((s) => (
        <StoreForm key={s.id} store={s} />
      ))}
      <h2>Добавить магазин</h2>
      <StoreForm />
    </main>
  );
}
