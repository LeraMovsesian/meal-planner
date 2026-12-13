import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { loadDataDir, DataError } from "@/data/load";
import { parseCsv } from "@/data/csv";
import { serializeCatalog } from "@/data/serialize";

const fx = (n: string) => path.join(__dirname, "..", "fixtures", n);

async function errorsOf(name: string): Promise<string[]> {
  try {
    await loadDataDir(fx(name));
  } catch (e) {
    expect(e).toBeInstanceOf(DataError);
    return (e as DataError).errors;
  }
  throw new Error("expected DataError");
}

function listFiles(dir: string, rel = ""): string[] {
  return readdirSync(path.join(dir, rel)).flatMap((n) => {
    const r = rel ? `${rel}/${n}` : n;
    return statSync(path.join(dir, r)).isDirectory() ? listFiles(dir, r) : [r];
  });
}

describe("loadDataDir", () => {
  it("loads the ok fixture", async () => {
    const c = await loadDataDir(fx("data-ok"));
    expect(c.stores).toHaveLength(2);
    expect(c.products).toHaveLength(3);
    expect(c.prices).toHaveLength(4);
    expect(c.recipes).toHaveLength(1);
    expect(c.products.find((p) => p.name === "Яйца куриные")).toMatchObject({ department: "dairy", unit: "pcs", gramsPerPiece: 55 });
    expect(c.prices[1]).toMatchObject({ product: "Молоко 2,5%", store: "", priceSom: 95 });
  });

  it("serializeCatalog reproduces the ok fixture byte-for-byte", async () => {
    const dir = fx("data-ok");
    const out = serializeCatalog(await loadDataDir(dir));
    expect([...out.keys()].sort()).toEqual(listFiles(dir).sort());
    for (const [rel, content] of out) expect(content, rel).toBe(readFileSync(path.join(dir, rel), "utf8"));
  });

  it("reports unknown product in recipe", async () => {
    expect(await errorsOf("data-bad-ref")).toContain("recipes/omlet.json: неизвестный продукт «Яйцо куринное»");
  });

  it("rejects prices with space or comma, with line numbers", async () => {
    const e = await errorsOf("data-bad-price");
    expect(e).toContain("prices.csv:3: цена «1 290» — нужно целое число сом");
    expect(e).toContain("prices.csv:4: цена «85,5» — нужно целое число сом");
  });

  it("rejects duplicate packages and duplicate prices, collecting all errors", async () => {
    const e = await errorsOf("data-bad-dup");
    expect(e).toContain("products/dairy.json: у «Молоко 2,5%» две упаковки «1 л»");
    expect(e).toContain("prices.csv:5: цена для «Молоко 2,5% / 1 л / globus» указана дважды");
    expect(e).toHaveLength(2);
  });

  it("rejects slug that differs from file name", async () => {
    expect(await errorsOf("data-bad-slug")).toContain("recipes/omlet.json: slug «omelet» не совпадает с именем файла");
  });

  it("DataError message joins errors by newline", async () => {
    try {
      await loadDataDir(fx("data-bad-dup"));
    } catch (e) {
      expect((e as DataError).message).toBe((e as DataError).errors.join("\n"));
    }
  });
});

describe("parseCsv", () => {
  it("handles quotes and escaped quotes", () => {
    expect(parseCsv('a,"b, c","d ""e"""\n')).toEqual([["a", "b, c", 'd "e"']]);
  });
});
