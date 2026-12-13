import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { listStores, upsertStore } from "@/db/queries/stores";
import { getSetting, setSetting } from "@/db/queries/settings";
import { closeTestDb, resetTestDb, setupTestDb } from "./helpers";

let db: Db;
beforeAll(async () => { db = await setupTestDb(); });
beforeEach(async () => { await resetTestDb(db); });
afterAll(async () => { await closeTestDb(); });

describe("stores", () => {
  it("upsertStore creates then updates multiplier", async () => {
    const created = await upsertStore(db, { code: "alma", name: "Алма", priceMultiplier: 1, sortOrder: 2, active: true });
    expect(created.id).toBeGreaterThan(0);
    const updated = await upsertStore(db, { id: created.id, code: "alma", name: "Алма", priceMultiplier: 1.15, sortOrder: 2, active: false });
    expect(updated.id).toBe(created.id);
    expect(updated.priceMultiplier).toBe(1.15);
    expect(updated.active).toBe(false);
    await upsertStore(db, { code: "globus", name: "Глобус", priceMultiplier: 1, sortOrder: 1, active: true });
    expect((await listStores(db)).map((s) => s.code)).toEqual(["globus", "alma"]);
  });
});

describe("store code immutability", () => {
  it("upsertStore update does not change code", async () => {
    const s = await upsertStore(db, { code: "alma", name: "Алма", priceMultiplier: 1, sortOrder: 1, active: true });
    const u = await upsertStore(db, { id: s.id, code: "hacked", name: "Алма 2", priceMultiplier: 1, sortOrder: 1, active: true });
    expect(u.code).toBe("alma");
    expect(u.name).toBe("Алма 2");
  });
});

describe("settings", () => {
  it("getSetting returns defaults when missing; setSetting persists promoBanner", async () => {
    const def = await getSetting(db, "promoBanner");
    expect(def.enabled).toBe(true);
    expect(def.title).toBe("Новогодний стол под твой бюджет");
    expect((await getSetting(db, "childCoefficients"))["1-3"]).toBe(0.4);
    await setSetting(db, "promoBanner", { enabled: false, badge: "b", title: "t", text: "x" });
    expect(await getSetting(db, "promoBanner")).toEqual({ enabled: false, badge: "b", title: "t", text: "x" });
    await setSetting(db, "promoBanner", { enabled: true, badge: "c", title: "t", text: "x" });
    expect((await getSetting(db, "promoBanner")).badge).toBe("c");
  });
});
