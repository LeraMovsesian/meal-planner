import { config } from "dotenv";
import { closeAll, getDb } from "@/db/client";
import { exportCatalog, writeExport } from "@/data/export";

config({ path: ".env" });

async function main(): Promise<number> {
  const dir = process.argv[2] ?? "data";
  const files = await exportCatalog(getDb());
  const r = await writeExport(dir, files);
  console.log(`Записано файлов: ${r.written} в ${dir}/`);
  if (r.removed.length) console.log(`Удалено устаревших: ${r.removed.join(", ")}`);
  return 0;
}

main()
  .then((code) => { process.exitCode = code; })
  .catch((e) => { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; })
  .finally(() => closeAll());
