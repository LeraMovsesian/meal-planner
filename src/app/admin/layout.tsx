import Link from "next/link";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/admin-session";
import { logoutAction } from "./login/actions";

const links = [
  { href: "/admin/stores", label: "Магазины" },
  { href: "/admin/products", label: "Продукты" },
  { href: "/admin/prices", label: "Цены" },
  { href: "/admin/recipes", label: "Рецепты" },
  { href: "/admin/settings", label: "Настройки" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Navigation only for a valid session, so the login page stays bare.
  const secret = process.env.SESSION_SECRET;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const authed = secret ? await verifySession(token, secret, Date.now()) : false;

  return (
    <div>
      {authed && (
        <header style={{ display: "flex", gap: 16, alignItems: "center", padding: "12px 24px", borderBottom: "1px solid #ccc" }}>
          <nav style={{ display: "flex", gap: 16 }}>
            {links.map((l) => (
              <Link key={l.href} href={l.href}>{l.label}</Link>
            ))}
          </nav>
          <form action={logoutAction} style={{ marginLeft: "auto" }}>
            <button type="submit">Выйти</button>
          </form>
        </header>
      )}
      {children}
    </div>
  );
}
