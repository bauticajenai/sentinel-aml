// One screenshot per section, to review sections up close.
//   node scripts/sections.mjs <output folder> [width] [url]
import { chromium } from "playwright-core";
const [outDir = ".", width = "1440", url = "http://localhost:5173/"] = process.argv.slice(2);
const w = Number(width);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: w < 600 ? 2 : 1, isMobile: w < 600, hasTouch: w < 600 });
await page.goto(url, { waitUntil: "networkidle" });
const ids = await page.$$eval("main > section, footer", (els) => els.map((e, i) => e.id || e.className.split(" ").pop() || `s${i}`));
const handles = await page.$$("main > section, footer");
for (let i = 0; i < handles.length; i++) {
  await handles[i].scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await handles[i].screenshot({ path: `${outDir}/${w}-${String(i).padStart(2, "0")}-${ids[i]}.png` });
}
await browser.close();
console.log(ids.join(", "));
