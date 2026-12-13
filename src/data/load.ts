import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { ZodType } from "zod";
import { DEPARTMENTS } from "@/db/enums";
import { parseCsvRows } from "./csv";
import {
  PRICES_HEADER, PRICE_SOURCES, ProductFileSchema, RecipeSchema, StoreFileSchema,
  type Catalog, type PriceRow,
} from "./format";

export class DataError extends Error {
  constructor(public readonly errors: string[]) {
    super(errors.join("\n"));
    this.name = "DataError";
  }
}

async function readText(dir: string, rel: string, errors: string[]): Promise<string | null> {
  try {
    return await readFile(path.join(dir, rel), "utf8");
  } catch {
    errors.push(`${rel}: файл не найден или не читается`);
    return null;
  }
}

async function listDir(dir: string, rel: string): Promise<string[]> {
  try {
    return (await readdir(path.join(dir, rel))).sort();
  } catch {
    return [];
  }
}

function parseJson<T>(text: string, schema: ZodType<T>, rel: string, errors: string[]): T | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    errors.push(`${rel}: некорректный JSON (${(e as Error).message})`);
    return null;
  }
  const res = schema.safeParse(raw);
  if (res.success) return res.data;
  for (const issue of res.error.issues) {
    const where = issue.path.length ? `${issue.path.join(".")}: ` : "";
    errors.push(`${rel}: ${where}${issue.message}`);
  }
  return null;
}

function isRealDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export async function loadDataDir(dir: string): Promise<Catalog> {
  const errors: string[] = [];
  const catalog: Catalog = { stores: [], products: [], prices: [], recipes: [] };

  // stores
  const storesText = await readText(dir, "stores.json", errors);
  if (storesText !== null) {
    catalog.stores = parseJson(storesText, StoreFileSchema, "stores.json", errors) ?? [];
    const seen = new Set<string>();
    for (const s of catalog.stores) {
      if (seen.has(s.code)) errors.push(`stores.json: магазин «${s.code}» указан дважды`);
      seen.add(s.code);
    }
  }

  // products
  const productFileOf = new Map<string, string>();
  for (const file of await listDir(dir, "products")) {
    const rel = `products/${file}`;
    const dep = file.replace(/\.json$/, "");
    if (!file.endsWith(".json")) { errors.push(`${rel}: ожидается файл .json`); continue; }
    if (!(DEPARTMENTS as readonly string[]).includes(dep)) { errors.push(`${rel}: неизвестный отдел «${dep}»`); continue; }
    const text = await readText(dir, rel, errors);
    if (text === null) continue;
    const items = parseJson(text, ProductFileSchema, rel, errors);
    if (!items) continue;
    for (const p of items) {
      const prev = productFileOf.get(p.name);
      if (prev) errors.push(`${rel}: продукт «${p.name}» уже есть в ${prev}`);
      else productFileOf.set(p.name, rel);
      const labels = new Set<string>();
      for (const k of p.packages) {
        if (labels.has(k.label)) errors.push(`${rel}: у «${p.name}» две упаковки «${k.label}»`);
        labels.add(k.label);
      }
      if (p.unit === "pcs" && p.gramsPerPiece === null) errors.push(`${rel}: у «${p.name}» единица «шт» требует gramsPerPiece`);
      catalog.products.push({ ...p, department: dep as (typeof DEPARTMENTS)[number] });
    }
  }

  // recipes
  const slugFile = new Map<string, string>();
  for (const file of await listDir(dir, "recipes")) {
    const rel = `recipes/${file}`;
    if (!file.endsWith(".json")) { errors.push(`${rel}: ожидается файл .json`); continue; }
    const text = await readText(dir, rel, errors);
    if (text === null) continue;
    const r = parseJson(text, RecipeSchema, rel, errors);
    if (!r) continue;
    if (r.slug !== file.replace(/\.json$/, "")) errors.push(`${rel}: slug «${r.slug}» не совпадает с именем файла`);
    const prev = slugFile.get(r.slug);
    if (prev) errors.push(`${rel}: slug «${r.slug}» уже есть в ${prev}`);
    else slugFile.set(r.slug, rel);
    for (const ing of r.ingredients) {
      if (!productFileOf.has(ing.product)) errors.push(`${rel}: неизвестный продукт «${ing.product}»`);
    }
    catalog.recipes.push(r);
  }

  // prices
  const pricesText = await readText(dir, "prices.csv", errors);
  if (pricesText !== null) {
    const rows = parseCsvRows(pricesText);
    const packages = new Map<string, Set<string>>();
    for (const p of catalog.products) packages.set(p.name, new Set(p.packages.map((k) => k.label)));
    const storeCodes = new Set(catalog.stores.map((s) => s.code));
    const seen = new Set<string>();
    const header = rows[0];
    if (!header || header.fields.join(",") !== PRICES_HEADER.join(",")) {
      errors.push(`prices.csv:${header?.line ?? 1}: заголовок должен быть «${PRICES_HEADER.join(",")}»`);
    }
    for (const { fields, line } of rows.slice(1)) {
      const at = `prices.csv:${line}`;
      if (fields.length !== PRICES_HEADER.length) {
        errors.push(`${at}: ожидается ${PRICES_HEADER.length} полей, найдено ${fields.length}`);
        continue;
      }
      const [product, pack, store, price, date, source] = fields;
      let ok = true;
      const pk = packages.get(product);
      if (!pk) { errors.push(`${at}: неизвестный продукт «${product}»`); ok = false; }
      else if (!pk.has(pack)) { errors.push(`${at}: у «${product}» нет упаковки «${pack}»`); ok = false; }
      if (store !== "" && !storeCodes.has(store)) { errors.push(`${at}: неизвестный магазин «${store}»`); ok = false; }
      if (!/^[1-9][0-9]*$/.test(price)) { errors.push(`${at}: цена «${price}» — нужно целое число сом`); ok = false; }
      if (!isRealDate(date)) { errors.push(`${at}: дата «${date}» — нужна реальная дата YYYY-MM-DD`); ok = false; }
      if (!(PRICE_SOURCES as readonly string[]).includes(source)) {
        errors.push(`${at}: источник «${source}» — допустимо: ${PRICE_SOURCES.join(", ")}`);
        ok = false;
      }
      if (!ok) continue;
      const key = JSON.stringify([product, pack, store]);
      if (seen.has(key)) { errors.push(`${at}: цена для «${product} / ${pack} / ${store || "база"}» указана дважды`); continue; }
      seen.add(key);
      catalog.prices.push({ product, package: pack, store, priceSom: Number(price), date, source: source as PriceRow["source"] });
    }
  }

  if (errors.length > 0) throw new DataError(errors);
  return catalog;
}
