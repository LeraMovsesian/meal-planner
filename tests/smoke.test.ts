import { describe, expect, it } from "vitest";

describe("smoke", () => {
  it("arithmetic works", () => {
    expect(1 + 1).toBe(2);
  });

  it("TEST_DATABASE_URL is set", () => {
    expect(process.env.TEST_DATABASE_URL).toBeTruthy();
  });
});
