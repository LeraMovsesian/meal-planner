import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadDataDir } from "@/data/load";
import { DEPARTMENTS } from "@/db/enums";

const dataDir = path.join(__dirname, "..", "..", "data");

// Source energy that P/F/C/fiber cannot explain; values are kept as in the source (USDA FDC).
const KCAL_EXCEPTIONS = new Set([
  "Уксус столовый 6%", // energy comes from acetic acid, not P/F/C
  "Уксус яблочный", // energy comes from acetic acid, not P/F/C
  "Разрыхлитель", // USDA kcal below its starch content; all baking-powder records disagree
  "Какао-порошок", // USDA food-specific Atwater factors for cocoa
  "Кориандр молотый", // USDA food-specific Atwater factors for spices
  "Перец красный молотый", // USDA food-specific Atwater factors for spices
]);

describe("data quality: products", async () => {
  const catalog = await loadDataDir(dataDir);
  const products = catalog.products;

  it("has at least 190 products", () => {
    expect(products.length).toBeGreaterThanOrEqual(190);
  });

  it("kcal matches 4·P + 9·F + 4·C + 2·fiber within max(15, 15%), except staples with 0 kcal and listed exceptions", () => {
    const bad = products
      .filter((p) => !(p.isStaple && p.kcal === 0))
      .filter((p) => !KCAL_EXCEPTIONS.has(p.name))
      .filter((p) => Math.abs(4 * p.protein + 9 * p.fat + 4 * p.carbs + 2 * p.fiber - p.kcal) > Math.max(15, 0.15 * p.kcal))
      .map((p) => `${p.name}: ${p.kcal} vs ${Math.round(4 * p.protein + 9 * p.fat + 4 * p.carbs + 2 * p.fiber)}`);
    expect(bad).toEqual([]);
  });

  it("edibleShare is in (0, 1]", () => {
    expect(products.filter((p) => !(p.edibleShare > 0 && p.edibleShare <= 1)).map((p) => p.name)).toEqual([]);
  });

  it("every product has at least one package", () => {
    expect(products.filter((p) => p.packages.length === 0).map((p) => p.name)).toEqual([]);
  });

  it("every product has a nutrition source", () => {
    expect(products.filter((p) => p.nutritionSource.trim() === "").map((p) => p.name)).toEqual([]);
  });

  it("dairy origin carries lactose; pork carries the pork dislike tag", () => {
    expect(products.filter((p) => p.origin === "dairy" && !p.allergens.includes("lactose")).map((p) => p.name)).toEqual([]);
    expect(products.filter((p) => p.containsPork && !p.dislikeTags.includes("pork")).map((p) => p.name)).toEqual([]);
  });

  it("covers all 10 departments", () => {
    const covered = new Set(products.map((p) => p.department));
    expect(DEPARTMENTS.filter((d) => !covered.has(d))).toEqual([]);
  });
});
