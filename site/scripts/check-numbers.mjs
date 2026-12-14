// Checks that every number visible on the page comes from results/metrics.json.
//   node scripts/check-numbers.mjs [url]      (dev or preview server must be running)
// 1. Collects all visible text (opening every accordion item), extracts each number
//    and looks it up among the values in metrics.json (as is, or x100 for percentages).
//    Numbers that are not metrics must be listed in ALLOWED with a reason.
// 2. Checks labelled places (stat row, table, versions, ablation, features) value by value,
//    so a right number in the wrong place is caught too.
// Exit code 1 if anything fails.
// Self-test: SELFTEST=1 node scripts/check-numbers.mjs serves the page a metrics.json with
// 0.869 changed to 0.868; the check must then FAIL (proof that it can catch a wrong number).
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const url = process.argv[2] ?? "http://localhost:5173/";
const M = JSON.parse(readFileSync(new URL("../../results/metrics.json", import.meta.url), "utf8"));

// Numbers on the page that are not model results, and why they are there.
const ALLOWED = {
  "10000": "USD reporting limit (domain fact, src/data/domain.ts)",
  "0": "scale explanations ('from 0 to 1') and the demo's empty case counter",
  "1": "scale explanations ('1 is perfect', 'from 0 to 1') and the licence name CDLA-Sharing-1.0",
  "7": "window in feature names ('7 days')",
  "48": "window in feature names ('48 hours')",
};

const NUM = /(?<![A-Za-z\d.])\$?\d[\d,]*(?:\.\d+)?(?:%|×)?/g;

function parse(tok) {
  const pctSign = tok.endsWith("%");
  const clean = tok.replace(/[$,%×]/g, "");
  return { tok, value: Number(clean), decimals: (clean.split(".")[1] ?? "").length, pct: pctSign };
}

// Every number stored in metrics.json, including numbers written inside its strings.
const known = [];
(function walk(x) {
  if (typeof x === "number") known.push(x);
  else if (typeof x === "string") for (const t of x.match(NUM) ?? []) known.push(parse(t).value);
  else if (x && typeof x === "object") Object.values(x).forEach(walk);
})(M);

const eq = (a, b) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
function explain({ value, pct }) {
  if (known.some((k) => eq(k, value) || eq(k * 100, value))) return "metrics.json";
  const key = String(value);
  if (!pct && ALLOWED[key]) return `allowed: ${ALLOWED[key]}`;
  return null;
}

// ---------- formatting, re-implemented independently of the site ----------
const pct = (x, d = 1) => `${(x * 100).toFixed(d)}%`;
const fx = (x, d) => x.toFixed(d);
const int = (x) => x.toLocaleString("en-US");
const row = (rows, method) => rows.find((r) => r.method === method);

const failures = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

const browser = await chromium.launch({ channel: "chrome" });
for (const [name, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport, isMobile: name === "phone", hasTouch: name === "phone" });
  if (process.env.SELFTEST) {
    await page.route(/metrics\.json/, async (route) => {
      const res = await route.fetch();
      route.fulfill({ response: res, body: (await res.text()).replaceAll("0.869", "0.868") });
    });
  }
  await page.goto(url, { waitUntil: "networkidle" });

  // Visible text, with every accordion item opened once.
  const texts = [await page.evaluate(() => document.body.innerText)];
  const items = page.locator(".c-acc button");
  for (let i = 0; i < (await items.count()); i++) {
    await items.nth(i).click();
    texts.push(await page.evaluate(() => document.querySelector("#results")?.parentElement?.innerText ?? ""));
  }
  await items.first().click();

  const seen = new Map();
  for (const t of texts) for (const tok of t.match(NUM) ?? []) seen.set(tok, parse(tok));
  let fromMetrics = 0;
  for (const n of seen.values()) {
    const why = explain(n);
    if (!why) fail(`${name} text`, `"${n.tok}" is not in metrics.json and not allowed`);
    else if (why === "metrics.json") fromMetrics++;
  }

  // ---------- labelled places ----------
  const m = row(M.v3_test_transfers, "Model");
  const v3 = M.versions.find((v) => v.version === "v3");
  const stats = await page.$$eval(".c-stat-row li", (lis) => lis.map((li) => [li.querySelector(".c-stat-label").textContent, li.querySelector(".c-stat-value").textContent]));
  const wantStats = { Precision: pct(m.precision), Recall: pct(m.recall), F1: fx(m.f1, 3), "PR-AUC": fx(v3.pr_auc, 3), "Alerts per real case": fx(m.alerts_per_true_case, 1) };
  for (const [label, val] of stats) if (wantStats[label] !== val) fail(`${name} stat row`, `${label} shows ${val}, expected ${wantStats[label]}`);
  if (stats.length !== Object.keys(wantStats).length) fail(`${name} stat row`, `found ${stats.length} tiles`);

  const table = await page.$$eval(".c-table tbody tr", (trs) => trs.map((tr) => [tr.querySelector("th").textContent.trim(), ...[...tr.querySelectorAll("td")].map((td) => td.textContent)]));
  const names = { "Rules, written by hand": "Rules, written by hand", "Rules, tuned (fair baseline)": "Rules, tuned on validation (fair baseline)", Model: "Model" };
  for (const [label, ...cells] of table) {
    const r = row(M.v3_test_transfers, names[label]);
    if (!r) { fail(`${name} table`, `unknown row ${label}`); continue; }
    const want = [int(r.alerts), int(r.caught), int(r.missed), pct(r.precision), pct(r.recall), fx(r.f1, 3), fx(r.alerts_per_true_case, 1)];
    want.forEach((w, i) => cells[i] !== w && fail(`${name} table`, `${label} column ${i + 1} shows ${cells[i]}, expected ${w}`));
  }

  const journey = await page.$$eval(".j-list li", (lis) => lis.map((li) => [li.querySelector(".j-version").textContent, ...[...li.querySelectorAll(".j-nums dd")].map((d) => d.textContent)]));
  for (const [ver, f1, prauc] of journey) {
    const v = M.versions.find((x) => x.version === ver);
    if (!v || f1 !== fx(v.f1, 3) || prauc !== fx(v.pr_auc, 3)) fail(`${name} versions`, `${ver} shows F1 ${f1}, PR-AUC ${prauc}`);
  }

  const abl = await page.$$eval(".a-chart li", (lis) => lis.map((li) => [li.querySelector(".a-step").textContent, ...[...li.querySelectorAll(".a-val")].map((d) => d.textContent)]));
  for (const [step, f1, prauc] of abl) {
    const s = M.verification.ablation.find((x) => x.step === step);
    if (!s || f1 !== fx(s.f1, 3) || prauc !== fx(s.pr_auc, 3)) fail(`${name} ablation`, `${step} shows F1 ${f1}, PR-AUC ${prauc}`);
  }

  const feats = await page.$$eval(".h-features li .h-fval", (els) => els.map((e) => e.textContent));
  M.top_features_gain.forEach(([, g], i) => feats[i] !== int(g) && fail(`${name} features`, `row ${i + 1} shows ${feats[i]}, expected ${int(g)}`));

  console.log(`${name}: ${seen.size} distinct numbers on the page, ${fromMetrics} from metrics.json; checked ${stats.length} stat tiles, ${table.length} table rows, ${journey.length} versions, ${abl.length} ablation steps, ${feats.length} features.`);
  await page.close();
}
await browser.close();

if (failures.length) {
  console.log(`\nFAILED (${failures.length}):\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASS: every number on the page is accounted for.");
