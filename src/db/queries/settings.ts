import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";

export type PromoBanner = { enabled: boolean; badge: string; title: string; text: string };
export type ChildCoefficients = Record<"1-3" | "4-6" | "7-10" | "11-14" | "15+", number>;
export type Settings = { promoBanner: PromoBanner; childCoefficients: ChildCoefficients };

export const CHILD_AGE_KEYS = ["1-3", "4-6", "7-10", "11-14", "15+"] as const;

export const DEFAULT_SETTINGS: Settings = {
  promoBanner: {
    enabled: true,
    badge: "Бонус к Новому году",
    title: "Новогодний стол под твой бюджет",
    text: "Праздничное меню, рецепты и список покупок с ценами",
  },
  childCoefficients: { "1-3": 0.4, "4-6": 0.55, "7-10": 0.7, "11-14": 0.85, "15+": 1 },
};

export async function getSetting<K extends keyof Settings>(db: Db, key: K): Promise<Settings[K]> {
  const [row] = await db.select().from(settings).where(eq(settings.key, key));
  if (!row) return DEFAULT_SETTINGS[key];
  // Merge over defaults so partially stored objects stay complete.
  const stored = row.value as Settings[K];
  return { ...DEFAULT_SETTINGS[key], ...stored };
}

export async function setSetting<K extends keyof Settings>(db: Db, key: K, value: Settings[K]): Promise<void> {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}
