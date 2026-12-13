import { db } from "@/db/client";
import { getSetting } from "@/db/queries/settings";
import { requireAdmin } from "@/lib/require-admin";
import { CoefficientsForm, PromoForm } from "./SettingsForms";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdmin();
  const [promo, coefs] = await Promise.all([getSetting(db, "promoBanner"), getSetting(db, "childCoefficients")]);
  return (
    <main style={{ padding: 24 }}>
      <h1>Настройки</h1>
      <h2>Промо-баннер</h2>
      <PromoForm value={promo} />
      <h2>Коэффициенты детских порций</h2>
      <CoefficientsForm value={coefs} />
    </main>
  );
}
