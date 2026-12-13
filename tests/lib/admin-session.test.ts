import { describe, it, expect } from "vitest";
import { signSession, verifySession, checkPassword } from "@/lib/admin-session";

const SECRET = "test-secret";
const DAY = 24 * 60 * 60 * 1000;

describe("admin session", () => {
  it("valid token verifies", async () => {
    const now = Date.now();
    const token = await signSession(now, SECRET);
    expect(await verifySession(token, SECRET, now + 1000)).toBe(true);
  });

  it("tampered token rejected", async () => {
    const now = Date.now();
    const token = await signSession(now, SECRET);
    const last = token.slice(-1);
    const tampered = token.slice(0, -1) + (last === "0" ? "1" : "0");
    expect(await verifySession(tampered, SECRET, now)).toBe(false);
    expect(await verifySession(token, "other-secret", now)).toBe(false);
  });

  it("expired token rejected", async () => {
    const now = Date.now();
    const token = await signSession(now - 31 * DAY, SECRET);
    expect(await verifySession(token, SECRET, now)).toBe(false);
  });

  it("missing token rejected", async () => {
    expect(await verifySession(undefined, SECRET, Date.now())).toBe(false);
    expect(await verifySession("", SECRET, Date.now())).toBe(false);
    expect(await verifySession("garbage", SECRET, Date.now())).toBe(false);
  });

  it("checkPassword true only for exact match", async () => {
    expect(await checkPassword("hunter2", "hunter2")).toBe(true);
    expect(await checkPassword("hunter3", "hunter2")).toBe(false);
    expect(await checkPassword("", "hunter2")).toBe(false);
    expect(await checkPassword("hunter22", "hunter2")).toBe(false);
  });
});
