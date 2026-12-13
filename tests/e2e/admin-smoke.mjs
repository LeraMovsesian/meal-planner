// Admin smoke test (not part of `npm test`). Usage: BASE_URL=... ADMIN_PASSWORD=... node tests/e2e/admin-smoke.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const PASSWORD = process.env.ADMIN_PASSWORD;
const STORES = ["Глобус", "Алма", "Народный", "SPAR", "Азия", "Азбука"];

function check(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function run() {
  check(PASSWORD, "ADMIN_PASSWORD is not set");
  const browser = await chromium.launch();
  try {
    const page = await (await browser.newContext()).newPage();
    page.setDefaultTimeout(15000);

    await page.goto(`${BASE}/admin`);
    check(page.url().includes("/admin/login"), `no redirect to login, at ${page.url()}`);

    await page.fill('input[name="password"]', "wrong-password-xyz");
    await page.click('button[type="submit"]');
    await page.getByText("Неверный пароль").waitFor();

    await page.fill('input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL((u) => !u.pathname.endsWith("/admin/login"));

    await page.goto(`${BASE}/admin/recipes`);
    const row = page.locator("tr", { hasText: "Плов с говядиной" });
    await row.waitFor();
    check((await row.innerText()).includes("✓"), "«Плов с говядиной» has no ✓ status");

    await page.goto(`${BASE}/admin/prices`);
    const heads = await page.locator("thead th").allInnerTexts();
    for (const s of STORES) check(heads.some((h) => h.trim() === s), `prices page misses store ${s}`);
  } finally {
    await browser.close();
  }
}

run().then(
  () => {
    console.log("admin smoke: OK");
    process.exit(0);
  },
  (e) => {
    console.error("admin smoke: FAILED\n" + (e?.stack ?? e));
    process.exit(1);
  },
);
