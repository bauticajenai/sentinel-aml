// Link-preview image (LinkedIn, etc.): the hero as rendered, 1200x630.
// Regenerate it after any change to the hero or to the numbers it shows:
//   npm run build && npx vite preview --port 4173   (in another terminal)
//   node scripts/og-image.mjs [url]
// Then raise the ?v= number of og:image in index.html, or LinkedIn keeps showing its cached copy.
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:4173/";
const browser = await chromium.launch({ channel: "chrome" });
// 1752x920 at 1200/1752 scale = 1200x630: exactly the hero (its max height is 920px) with its "simulated" notice.
const page = await browser.newPage({ viewport: { width: 1752, height: 920 }, deviceScaleFactor: 1200 / 1752 });
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
await page.screenshot({ path: new URL("../public/og.png", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
await browser.close();
console.log("wrote public/og.png");
