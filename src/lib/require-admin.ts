import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession } from "@/lib/admin-session";

/** Re-verifies the admin session inside server actions/pages; redirects to login if invalid. */
export async function requireAdmin(): Promise<void> {
  const secret = process.env.SESSION_SECRET;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const ok = secret ? await verifySession(token, secret, Date.now()) : false;
  if (!ok) redirect("/admin/login");
}
