/**
 * Visual capture: renders design artboards (from the Claude Design export) and the
 * matching live screens at 390×844 on iPhone WebKit, for side-by-side review.
 *
 *   node --env-file=.env.local tests/visual/capture.mjs [baseUrl] [screen...]
 *
 * Writes PNGs to tests/visual/out/{design,app}-<id>.png.
 */
import { webkit, devices } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out");
const base = process.argv[2] ?? "http://localhost:3100";
const SCREENS = {
  "1b": { path: "/dashboard" },
  "1c": { path: "/map?b=0d0d0d0d-0000-4000-8000-0000000000b1" },
  "1d": { path: "/prospects/0d0d0d0d-0000-4000-8000-0000000000b2?from=map" },
  "1e": { path: "/prospects/0d0d0d0d-0000-4000-8000-0000000000b2?from=map&log=1" },
  "1f": { path: "/prospects" },
  "1g": { path: "/prospects/import" },
  settings: { path: "/settings" },
};
const wanted = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(SCREENS);

await mkdir(out, { recursive: true });
const browser = await webkit.launch();
const iphone = { ...devices["iPhone 14"], viewport: { width: 390, height: 844 } };

// Design artboards.
{
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(here, "design.dc.html")).href);
  await page.waitForTimeout(2500);
  for (const id of wanted) {
    const card = page.locator(`[id="${id}"] .dv-card`).first();
    if (await card.count()) await card.screenshot({ path: path.join(out, `design-${id}.png`) });
  }
  await page.close();
}

// Live app.
const ctx = await browser.newContext(iphone);
const page = await ctx.newPage();
await page.goto(`${base}/login`);
await page.fill("#email", process.env.DEV_LOGIN_EMAIL);
await page.fill("#password", process.env.DEV_LOGIN_PASSWORD);
await Promise.all([page.waitForURL(/dashboard/, { timeout: 30000 }), page.click("button[type=submit]")]);
for (const id of wanted) {
  await page.goto(`${base}${SCREENS[id].path}`);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(out, `app-${id}.png`), fullPage: id === "1d" });
}
await browser.close();
console.log("captured", wanted.join(", "));
