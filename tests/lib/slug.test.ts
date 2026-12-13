import { describe, expect, it } from "vitest";
import { slugify } from "@/lib/slug";

describe("slugify", () => {
  it("transliterates Russian to Latin", () => {
    expect(slugify("Плов с говядиной")).toBe("plov-s-govyadinoy");
    expect(slugify("Шорпо (суп)")).toBe("shorpo-sup");
    expect(slugify("  Ёжики  ")).toBe("yozhiki");
  });
  it("handles special letters and collapses separators", () => {
    expect(slugify("Щи, хлеб -- цезарь")).toBe("shchi-khleb-tsezar");
    expect(slugify("Объём ЮЭ Ы")).toBe("obyom-yue-y");
    expect(slugify("Борщ №2 / 3 шт.")).toBe("borshch-2-3-sht");
  });
  it("returns empty string when nothing usable", () => {
    expect(slugify("!!!")).toBe("");
  });
});
