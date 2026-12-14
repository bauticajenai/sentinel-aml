// Loads the page at several widths (and with reduced motion) and reports errors,
// horizontal overflow, elements wider than the screen, glued words, and tap targets under 40px on phones.
//   node scripts/widths.mjs [url]
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:5173/";
const runs = [
  { w: 320, mobile: true }, { w: 390, mobile: true }, { w: 768, mobile: true },
  { w: 1024 }, { w: 1440 }, { w: 1920 }, { w: 390, mobile: true, reduced: true },
];
const browser = await chromium.launch({ channel: "chrome" });
let bad = 0;
for (const r of runs) {
  const ctx = await browser.newContext({ viewport: { width: r.w, height: 900 }, isMobile: !!r.mobile, hasTouch: !!r.mobile, reducedMotion: r.reduced ? "reduce" : "no-preference" });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await page.goto(url, { waitUntil: "networkidle" });
  // Run a scan so the demo's case buttons exist too.
  await page.getByRole("button", { name: "Run network scan" }).click();
  await page.waitForTimeout(1800);
  const res = await page.evaluate((mobile) => {
    const W = window.innerWidth;
    const overflow = document.documentElement.scrollWidth - W;
    const wide = [...document.querySelectorAll("body *")]
      .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.right > W + 1 && !el.closest(".c-table-wrap") && getComputedStyle(el).position !== "fixed"; })
      .slice(0, 5).map((el) => el.tagName.toLowerCase() + "." + [...el.classList].join("."));
    const small = mobile ? [...document.querySelectorAll("a, button")]
      .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height < 40 && !el.closest(".c-skip"); })
      .map((el) => `${el.textContent.trim().slice(0, 24)} (${Math.round(el.getBoundingClientRect().height)}px)`) : [];
    // Words glued together, e.g. "networks.Sentinel" after a hidden <br>.
    const glued = document.body.innerText.match(/[a-z][.,;:][A-Z][a-z]+/g) ?? [];
    return { overflow, wide, small: [...new Set(small)].slice(0, 8), glued };
  }, !!r.mobile);
  const label = `${r.w}px${r.reduced ? " reduced-motion" : ""}`;
  const issues = [];
  if (errs.length) issues.push(`errors: ${errs.join(" | ")}`);
  if (res.overflow > 0) issues.push(`page ${res.overflow}px wider than screen`);
  if (res.wide.length) issues.push(`wider than screen: ${res.wide.join(", ")}`);
  if (res.glued.length) issues.push(`glued words: ${res.glued.join(", ")}`);
  if (res.small.length) issues.push(`small tap targets: ${res.small.join(", ")}`);
  console.log(`${label}: ${issues.length ? issues.join("; ") : "ok"}`);
  bad += issues.length;
  await ctx.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
