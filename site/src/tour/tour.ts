/**
 * Recording mode: https://sentinelaml.vercel.app/?tour=1
 * Plays a 33-second walk-through of the page for screen recording, following
 * a fixed script, with a caption over each scene:
 *   0-3 s   hero
 *   3-8 s   the problem
 *   8-17 s  the demo (scan, first case, money path, "why it was flagged")
 *   17-24 s results (model against rules)
 *   24-29 s verification
 *   29 s on end card (stays)
 * The navigation bar, cursor and scrollbar are hidden. `?tour=1&captions=0`
 * plays it without captions.
 *
 * This file and tour.css are loaded only when ?tour=1 is in the address
 * (dynamic import in main.tsx), so the normal site is unchanged.
 * Reload the page to record again.
 */
import "./tour.css";
import { num } from "../data/format";
import { transfers } from "../data/metrics";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Smooth scroll to a page position over `ms`, independent of the CSS and of reduced-motion settings. */
function scrollToY(y: number, ms = 1200) {
  const start = window.scrollY;
  const end = Math.max(0, Math.min(y, document.documentElement.scrollHeight - window.innerHeight));
  return new Promise<void>((resolve) => {
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms);
      window.scrollTo(0, start + (end - start) * easeInOut(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

function topOf(selector: string, margin = 0) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`tour: ${selector} not found`);
  return el.getBoundingClientRect().top + window.scrollY - margin;
}

const scrollTo = (selector: string, margin = 0) => scrollToY(topOf(selector, margin));

function waitFor<T extends Element>(selector: string, timeout = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const check = () => {
      const el = document.querySelector<T>(selector);
      if (el) resolve(el);
      else if (performance.now() - t0 > timeout) reject(new Error(`tour: ${selector} did not appear`));
      else setTimeout(check, 100);
    };
    check();
  });
}

function endCard() {
  const card = document.createElement("div");
  card.className = "tour-end";
  card.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5" />
      <path d="M12 5.5 L18 16 L6 16 Z" fill="none" stroke="currentColor" stroke-width="1.2" />
      <circle cx="12" cy="5.5" r="2" fill="currentColor" />
      <circle cx="18" cy="16" r="2" fill="currentColor" />
      <circle cx="6" cy="16" r="2" fill="#ff5c63" />
    </svg>
    <p class="tour-end-title">Sentinel AML</p>
    <p class="tour-end-sub">Demo and code in the comments</p>`;
  document.body.appendChild(card);
  requestAnimationFrame(() => card.classList.add("is-on"));
}

/** The caption over each scene; does nothing with ?captions=0. */
function makeCaption(enabled: boolean) {
  const el = document.createElement("p");
  el.className = "tour-caption";
  el.setAttribute("aria-live", "polite");
  if (enabled) document.body.appendChild(el);
  return async (text: string | null) => {
    if (!enabled) return;
    el.classList.remove("is-on");
    await wait(300);
    if (text) {
      el.textContent = text;
      el.classList.add("is-on");
    }
  };
}

export async function runTour() {
  const params = new URLSearchParams(window.location.search);
  const withCaptions = params.get("captions") !== "0";
  const root = document.documentElement;
  root.classList.add("tour");
  if (withCaptions) root.classList.add("tour-captions");
  window.scrollTo(0, 0);
  await document.fonts.ready;
  await wait(300);

  const caption = makeCaption(withCaptions);
  const narrow = window.matchMedia("(max-width: 900px)").matches;
  // Numbers come from results/metrics.json, like everywhere else on the site.
  const model = num(transfers.model.alerts_per_true_case, 1);
  const rules = Math.round(transfers.tunedRules.alerts_per_true_case);

  // Keep to the script: each scene ends at a fixed second.
  const t0 = performance.now();
  const until = (s: number) => wait(Math.max(0, t0 + s * 1000 - performance.now()));

  // 0-3 s: hero.
  void caption("Banks chase thousands of false laundering alerts.");
  await until(3);

  // 3-8 s: the problem.
  void caption("Laundering hides in networks, not single transfers.");
  await scrollTo("#problem");
  await until(8);

  // 8-17 s: the demo. Scan, open the first case, show the money path.
  void caption("Sentinel AML scans the network and explains every alert.");
  await scrollTo(".d-steps", 24);
  await wait(400);
  document.querySelector<HTMLButtonElement>(".d-actions .c-pill-accent")?.click();
  const first = await waitFor<HTMLButtonElement>(".d-case-open");
  await wait(400);
  // The scan already opens the newest case; click only if the first one is not open.
  if (first.getAttribute("aria-pressed") !== "true") first.click();
  if (narrow) {
    // On a phone the explanation sits below the network: bring it into view.
    await until(13);
    await scrollTo(".d-side .d-panel + .d-panel", 16);
  }
  await until(17);

  // 17-24 s: results, the model against the rules.
  void caption(`${model} alerts per real case. Rules need ${rules}.`);
  await scrollTo("#compare-title", 48);
  await until(24);

  // 24-29 s: verification.
  void caption("Tested against fair rules, leakage and luck.");
  await scrollTo("#verification", -72); // a little past the top padding, so the cards clear the caption
  await until(29);

  // 29 s on: end card, which carries the last line itself.
  void caption(null);
  endCard();
}
