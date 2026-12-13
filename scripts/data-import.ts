import { config } from "dotenv";
import { closeAll, getDb } from "@/db/client";
import { DataError, loadDataDir } from "@/data/load";
import { importCatalog, type Counts } from "@/data/import";

config({ path: ".env" });

const LABELS: [keyof Counts, string][] = [
  ["stores", "магазины"], ["products", "продукты"], ["packages", "упаковки"], ["prices", "цены"], ["recipes", "рецепты"],
];
const line = (title: string, c: Counts) => `${title}: ${LABELS.map(([k, l]) => `${l} ${c[k]}`).join(", ")}`;

async function main(): Promise<number> {
  const dir = process.argv[2] ?? "data";
  let catalog;
  try {
    catalog = await loadDataDir(dir);
  } catch (e) {
    if (e instanceof DataError) {
      console.error(`Ошибки в файлах данных (${e.errors.length}):`);
      for (const msg of e.errors) console.error(`  - ${msg}`);
      return 1;
    }
    throw e;
  }
  const r = await importCatalog(getDb(), catalog);
  const total = (c: Counts) => Object.values(c).reduce((a, b) => a + b, 0);
  if (total(r.created) + total(r.updated) === 0) {
    console.log("Изменений нет.");
  } else {
    console.log(line("Создано", r.created));
    console.log(line("Обновлено", r.updated));
  }
  console.log(line("Без изменений", r.unchanged));
  if (r.onlyInDb.products.length) console.log(`Есть в базе, нет в файлах (продукты): ${r.onlyInDb.products.join("; ")}`);
  if (r.onlyInDb.recipes.length) console.log(`Есть в базе, нет в файлах (рецепты): ${r.onlyInDb.recipes.join("; ")}`);
  if (r.recipeErrors.length) {
    console.error(`Рецепты с ошибками проверки (${r.recipeErrors.length}):`);
    for (const e of r.recipeErrors) for (const msg of e.errors) console.error(`  - ${e.slug}: ${msg}`);
    return 1;
  }
  return 0;
}

main()
  .then((code) => { process.exitCode = code; })
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => closeAll());
