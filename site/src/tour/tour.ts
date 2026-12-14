/**
 * Recording mode: https://sentinelaml.vercel.app/?tour=1
 * Plays a fixed walk-through of the page for screen recording: hero, the
 * problem, the demo (scan, first case, money path), results, verification,
 * and an end card. The navigation bar, cursor and scrollbar are hidden.
 *
 * This file and tour.css are loaded only when ?tour=1 is in the address
 * (dynamic import in main.tsx), so the normal site is unchanged.
 * Reload the page to record again.
 */
import "./tour.css";

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Smooth scroll to a page position over `ms`, independent of the CSS and of reduced-motion settings. */
function scrollToY(y: number, ms = 1400) {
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

export async function runTour() {
  const root = document.documentElement;
  root.classList.add("tour");
  window.scrollTo(0, 0);
  await document.fonts.ready;
  const narrow = window.matchMedia("(max-width: 900px)").matches;

  // 1. Hero.
  await wait(4000);

  // 2. The problem.
  await scrollTo("#problem");
  await wait(4500);

  // 3. Demo: scan, open the first case, show the money path.
  await scrollTo(".d-steps", 24);
  await wait(1200);
  document.querySelector<HTMLButtonElement>(".d-actions .c-pill-accent")?.click();
  const first = await waitFor<HTMLButtonElement>(".d-case-open");
  await wait(600);
  // The scan already opens the newest case; click only if the first one is not open.
  if (first.getAttribute("aria-pressed") !== "true") first.click();
  await wait(narrow ? 3000 : 5000);
  if (narrow) {
    // On a phone the explanation sits below the network: bring it into view.
    await scrollTo(".d-side .d-panel + .d-panel", 16);
    await wait(4000);
  }

  // 4. Results: the headline numbers, then the comparison with the rules.
  await scrollTo("#results");
  await wait(4000);
  await scrollTo("#compare-title", 48);
  await wait(4000);

  // 5. Verification.
  await scrollTo("#verification");
  await wait(4500);

  // 6. End card.
  endCard();
}
