import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db/client";
import { getProduct } from "@/db/queries/products";
import { requireAdmin } from "@/lib/require-admin";
import { deletePackageAction } from "../actions";
import { DeleteProductForm, PackageForm, ProductForm } from "../ProductForms";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id: idRaw } = await params;
  if (idRaw === "new") {
    return (
      <main style={{ padding: 24 }}>
        <p><Link href="/admin/products">← Продукты</Link></p>
        <h1>Новый продукт</h1>
        <ProductForm />
      </main>
    );
  }
  if (!/^\d+$/.test(idRaw)) notFound();
  const product = await getProduct(db, Number(idRaw));
  if (!product) notFound();
  return (
    <main style={{ padding: 24 }}>
      <p><Link href="/admin/products">← Продукты</Link></p>
      <h1>{product.name}</h1>
      <ProductForm product={product} />
      <h2>Упаковки</h2>
      {product.packages.length === 0 && <p>Упаковок пока нет — добавьте хотя бы одну, чтобы указать цену.</p>}
      {product.packages.map((pk) => (
        <div key={pk.id} style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <PackageForm productId={product.id} pkg={pk} />
          <form action={deletePackageAction}>
            <input type="hidden" name="id" value={pk.id} />
            <input type="hidden" name="productId" value={product.id} />
            <button type="submit">Удалить</button>
          </form>
        </div>
      ))}
      <h3>Добавить упаковку</h3>
      <PackageForm productId={product.id} />
      <h2>Удаление</h2>
      <DeleteProductForm id={product.id} />
    </main>
  );
}
