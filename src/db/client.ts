import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

const clients = new Map<string, ReturnType<typeof postgres>>();

export function getDb(url: string | undefined = process.env.DATABASE_URL): Db {
  if (!url) throw new Error("DATABASE_URL is not set");
  let client = clients.get(url);
  if (!client) {
    client = postgres(url, { max: 5, onnotice: () => {} });
    clients.set(url, client);
  }
  return drizzle(client, { schema });
}

export async function closeAll(): Promise<void> {
  const all = [...clients.values()];
  clients.clear();
  await Promise.all(all.map((c) => c.end({ timeout: 5 })));
}

let _db: Db | undefined;
/** Default DB from DATABASE_URL, created lazily on first use. */
export const db: Db = new Proxy({} as Db, {
  get(_t, prop) {
    _db ??= getDb();
    const v = Reflect.get(_db as object, prop);
    return typeof v === "function" ? v.bind(_db) : v;
  },
});
