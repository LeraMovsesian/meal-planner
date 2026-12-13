import { describe, expect, it } from "vitest";
import { parseNumber } from "@/lib/parse-number";

describe("parseNumber", () => {
  it("handles comma decimal and spaces", () => {
    expect(parseNumber("1,5")).toBe(1.5);
    expect(parseNumber("1 250")).toBe(1250);
    expect(parseNumber("1 250")).toBe(1250);
    expect(parseNumber(" 2.25 ")).toBe(2.25);
  });
  it("returns null for invalid input", () => {
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("  ")).toBeNull();
    expect(parseNumber("1,2,3")).toBeNull();
    expect(parseNumber("Infinity")).toBeNull();
  });
});
