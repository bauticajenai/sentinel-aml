// Full-page screenshots of the running site, as a phone and as a desktop.
// Uses the Chrome already installed on this machine (no browser download).
//   node scripts/shots.mjs <output folder> [url]
import { chromium } from "playwright-core";

const [outDir = ".", url = "http://localhost:5173/"] = process.argv.slice(2);
const sizes = [
  { name: "phone", width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: "desktop", width: 1440, height: 900, deviceScaleFactor: 1 },
];

const browser = await chromium.launch({ channel: "chrome" });
const problems = [];
for (const { name, ...viewport } of sizes) {
  const { width, height, ...rest } = viewport;
  const page = await browser.newPage({ viewport: { width, height }, ...rest });
  page.on("pageerror", (e) => problems.push(`[${name}] page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`[${name}] console: ${m.text()}`));
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 0) problems.push(`[${name}] page is ${overflow}px wider than the screen`);
  await page.screenshot({ path: `${outDir}/${name}-first-screen.png` });
  // Scroll through once so lazy images load before the full-page shot.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${outDir}/${name}.png`, fullPage: true });
  await page.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "No errors, no horizontal overflow.");
