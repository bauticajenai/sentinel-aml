# Sentinel AML — project context for Claude Code

## Purpose
- A portfolio project by Bautista Cajén. His name and LinkedIn appear in the site footer as author credit.
- Goal of this phase: a polished, interactive showcase website to share on LinkedIn. The model work is DONE; do not retrain or change results.
- Confirm before anything destructive and before deploying. The owner's personal working preferences live in Claude's local memory, not in this public file.

## What the project is
A money-laundering detector on a network of bank accounts. A two-stage LightGBM model scores every transfer using features about the transfer, the accounts' recent behaviour, deviation from each account's own profile, network patterns (cycles, scatter-gather, gather-scatter) and the risk of neighbouring accounts. Trained and tested on IBM's synthetic AML dataset (HI-Small, ~5M transfers) with a strict time-based split, and verified (fair rule baseline, ablation, shuffled-label leakage test, seeds).

## Repository layout
- `model/` — Python package `sentinel/`, `run.py`, `verify.py`, `tests/`, and `sentinel_aml.ipynb` (the Kaggle notebook that produced the results). Do not modify the model unless asked.
- `results/metrics.json` — THE source of truth for every number shown on the site. `results/kaggle_output_raw.txt` is the raw output it came from. `results/pr_curve.png` may be added by Bautista from the Kaggle output.
- `demo/index.html` — the first prototype: a single-file canvas demo with simulated accounts (force-directed graph, radar scan, case queue, "why it was flagged" panel). Its interaction ideas live on in `site/src/sections/Demo.tsx`; its HUD look was replaced.
- `site/` — the website (Vite + React + TypeScript, static).
- Links for the site: GitHub https://github.com/bauticajenai/sentinel-aml · LinkedIn https://www.linkedin.com/in/bautistacajen/ (both live in `site/src/data/links.ts`).
- The repo root is this folder (`Sentinel/sentinel-aml/sentinel-aml/`), not the outer `Sentinel/` folder. Git remote: origin = github.com/bauticajenai/sentinel-aml, branch main.
- PRIVACY: no personal data in the repository beyond the author credit (name and LinkedIn in the site footer). Commits use the repo-local GitHub noreply identity set in .git/config, never a personal email. Before any push, check `git log --format='%an <%ae>'` and `git grep` the tree for personal details.

## Commands
Model (run from `model/`, because the scripts and tests import `sentinel` as a top-level package). Python is not installed on this Windows machine; the real results were produced on Kaggle, so local runs are only for checking code.
- `pip install -r requirements.txt`
- `python -m pytest tests` — all tests; single test: `python -m pytest tests/test_features.py::test_no_future_leak_in_any_feature`
- `python run.py --synthetic` — full pipeline on generated data (~1-2 min), writes `reports/results.md`, `results.json` and `pr_curve.png`
- `python verify.py --synthetic` — ablation, shuffled-label test and seed checks, writes `reports_verify/verify.md`
- Real benchmark: `python run.py --ibm HI-Small_Trans.csv` (the CSV comes from Kaggle and is gitignored, along with `data/` and every `*.csv`)
- Synthetic-data numbers are optimistic and must never end up in `results/metrics.json` or on the site.

Site (run from `site/`; Node 24 and npm are installed):
- `npm install` once, then `npm run dev` and open http://localhost:5173 (changes appear as soon as a file is saved)
- `npm run build`: type-check plus production build into `site/dist/`. Run it before saying something works.
- `npm run check:numbers` (dev server running): every number visible on the page must be in metrics.json or in the script's ALLOWED list with a reason. It also compares the stat row, table, versions, ablation and features cell by cell. `SELFTEST=1` serves a tampered metrics.json and must FAIL. Run it after any change to text or numbers.
- `npm run check:widths` (dev server running): 320 to 1920 px plus reduced motion; reports page errors, overflow, glued words and tap targets under 40 px on phones. It clicks Run network scan first.
- `node scripts/sections.mjs <folder> [width]` (dev server running): one screenshot per section, for close review.
- `npm run shots -- <folder>` (with the dev server running): full-page screenshots at a 390 px phone and at 1440 px, saved as `phone.png`, `desktop.png` and `*-first-screen.png`. It also reports page errors and horizontal overflow. It uses the installed Chrome through playwright-core. Plain `chrome --headless --window-size=390,...` is not a valid phone check, because Chrome clamps the width to about 500 px.

Security audit before each publication (Bautista's rule, 2026-12-13): use the `security-audit` skill (Cloudflare, installed in ~/.claude/skills/security-audit), unit-review workflow, output OUTSIDE the repo (~/security-audit-skill/sentinel-aml/run-N). Keep the reports private. The `claude` on PATH (2.1.114) is too old for the current model, so start the reviewers with `delegate/run-agents.cjs --harness claude --launcher <the VS Code extension's resources/native-binary/claude.exe>`. Run 1 (commit 381f772): 0 findings, 0 OSV advisories in 72 npm packages. model/requirements.txt pins no versions, so it cannot be checked. Run 2 (incremental, commit bcc8dbe): 0 findings. Run 1 had missed site/src/data, which the old `data/` ignore rule hid from git. Always build from a fresh clone (`git clone . <tmp>` then `npm ci && npm run build` in site/) before publishing: it is what Vercel does.

## Site architecture
- `src/App.tsx` composes the page: nav, then `src/sections/*` in the order of "Site structure" below, then the Footer. All styles are in `src/styles/site.css`; class prefixes mark the section (`c-` shared, `p-` Problem, `d-` Demo, `j-` Journey, `a-` Ablation, `v-` Verification, `h-` How it works, `l-` Limitations, `f-` Footer).
- `src/data/domain.ts` holds domain facts that are not model results (the USD 10,000 reporting limit, the demo's rule thresholds). Model numbers never go there.
- `src/data/metrics.ts` is the only file that reads `results/metrics.json` (outside `site/`, which is why `server.fs.allow: [".."]` is set in vite.config.ts). It looks rows up by method name and throws when one is missing. Components import numbers from it, never from the JSON directly.
- `src/data/format.ts` (`num`, `pct`, `int`) throws when the requested number of decimals would round a value. When it throws, raise the decimals; do not round.
- `src/graph/network.ts` holds the simulated network (seeded generator, planted cycle and fan-in, force layout, `settle()` before the first frame). `src/graph/hero.ts` builds the hero picture. From 721 px up it is a full-width background (`c-hero-bg` in Hero.tsx; a denser network; `fit: "stretch"` in view.ts; the cycle and the fan-in moved to the lower left and right with `place`, clear of the text; a radial mask fades it behind the copy). On phones it sits below the buttons. `src/graph/detect.ts` is the demo's rule-style pattern search (cycles, fan-in), not the model. `src/graph/view.ts` draws on a canvas: alerts, focus with a numbered money path, selection and the scan sweep. Drawing stops off-screen, and only laundering edges and the sweep animate.
- Recording mode: `?tour=1` plays a 33-second scripted walk-through for screen recording with a caption per scene: hero 0-3 s, problem 3-8, demo 8-17 (scan, first case, money path), results 17-24 (the model against the rules), verification 24-29, end card from 29 s. `&captions=0` drops the captions. The caption numbers come from metrics.ts. The nav, cursor and scrollbar are hidden. `src/tour/tour.ts` and `tour.css` are a separate chunk that `main.tsx` imports only with that parameter, so the normal site never loads them. If a section id or a demo class changes, update the selectors in tour.ts.
- `results/pr_curve.png` is picked up with `import.meta.glob` in Results.tsx and shown only if it exists. It is a matplotlib image (white background, rules drawn in red), so its caption explains its colours.

## Model architecture (read only, unless asked to change it)
- `data.py` loads the IBM CSV into one standard schema (`ts, src, dst, amount, currency, fmt, cross_bank, cross_currency, label`). It converts amounts to USD using rates inferred from the dataset's own cross-currency rows. `temporal_split` splits by time 60/20/20, never at random.
- `features.py` builds four feature groups (transfer, recent behaviour, own-profile deviation, network paths). Everything rests on `window_agg`, which computes rolling sums and counts with `merge_asof(allow_exact_matches=False)`, so a feature only sees transfers strictly before the one being scored. Breaking this rule leaks the answer; `tests/test_features.py::test_no_future_leak_in_any_feature` checks it. `path_counts` counts 2- and 3-hop paths and skips the 3-hop one when the join would pass `max_rows` (this is what happened on HI-Small).
- `pipeline.py` adds the fifth group, neighbour risk. Stage 1 scores the training rows out-of-fold over contiguous time blocks. Each account's mean stage-1 score over the past 7 days becomes a feature for stage 2. `tune` runs the Optuna search.
- `model.py` holds LightGBM training with early stopping on validation, the F1-optimal threshold chosen on validation, transfer-level and account-level scoring, the top-0.1% and top-0.5% capacity views, and SHAP reasons (`pred_contrib`).
- `rules.py` holds the hand-written rules and the fair baseline (a grid search over thresholds and rule combinations on validation).
- `weekday` is dropped by default (a simulator artefact). `verify.py` lists the PROFILE and NETWORK feature names by hand, so a new feature has to be added there too.
- `sentinel_aml.ipynb` contains its own copy of every module, written with `%%writefile` cells. Any change to the `.py` files has to be mirrored in the notebook, or Kaggle will run old code.

## Non-negotiable rules for the site
1. Every metric comes from `results/metrics.json`, imported at build time. Never type a number by hand, never round in a way that changes meaning, never invent a metric (no ROC, no "accuracy", no PR-curve points that are not in the data).
2. The interactive graph uses SIMULATED accounts. Label it clearly as a simulation; it is an illustration, not the model running.
3. Honest framing: say "comparable to published results", never "beats". Show the limitations section. The headline F1 (0.607) is a single tuned run; the verification rows use default parameters (0.529 ± 0.018 over seeds). Explain this where both appear.
4. The visual style is inspired by mercury.com (chosen by Bautista on 2026-12-13 over the original HUD). Never copy Mercury's code, photos, fonts, logo, copy or brand assets, and never use the 21st.dev captures of mercury.com.
5. Clarity over spectacle: the first version of the demo was "dizzying". One idea per section, calm motion, nothing animating that does not carry meaning, `prefers-reduced-motion` respected.

## Design direction ("clean" fintech style)
- Palette chosen by Bautista (2026-12-13): off-white #F8FAFC (light sections), slate #1E293B (dark sections and text on light; cards #263449, footer #0F172A), accent #2563EB. Dark and light sections alternate. Large headings in DM Sans 500 with tight tracking, pill buttons in the accent colour, thin divider lines, lists where one item opens, dark app-like cards, rows of big numbers split by vertical rules. Tokens are the CSS variables at the top of site.css.
- Colour meaning is fixed across the site: blue = model (#60A5FA on dark, #2563EB on light), amber = rules (#f0a64a / #a2631a), red = laundering and alerts (#ff5c63), green only for a passed check.
- Must read well on a phone (LinkedIn traffic is mostly mobile) and at 1440 px.

## Site structure (single page, sections in this order)
1. Hero — title, the finding in one line (model needs 1.2 alerts per real case vs 17.1 for rules tuned the same way), the live simulated network as the picture, CTA to GitHub.
2. The problem — what laundering is and why it hides in networks; four small animated diagrams: cycle, fan-in/structuring, scatter-gather, gather-scatter.
3. Interactive demo — port of demo/index.html (scan, case queue, numbered money path, "why it was flagged"), labelled as simulated.
4. Results — KPI tiles (precision, recall, F1, PR-AUC, alerts per true case); model vs hand-written rules vs tuned rules; account-level view; analyst-capacity view (top 0.1% / 0.5% reviewed); PR curve image if present.
5. The journey — v1 → v2 → v3 with what changed at each step (from `versions`).
6. What each feature group adds — the ablation steps; note that F1 dips at "own-profile deviation" while PR-AUC rises, and explain why.
7. Verification — leakage test (PASS), fair baseline, seed stability, weekday decision.
8. How it works — pipeline diagram: data → features (5 groups) → stage 1 → neighbour risk → model → threshold → alerts with SHAP reasons → human analyst decides.
9. Limitations and next steps — from `known_limitations` and `next_steps`.
10. Footer — GitHub repo, dataset link, author, short "built with" list.
Language: English for the site (international audience); optional ES toggle later.

## Tech
- Vite + React + TypeScript in `site/`, plain CSS, no chart or graph library: canvas for the network, HTML/SVG for charts. Fonts come from @fontsource (self-hosted).
- Live at https://sentinelaml.vercel.app/ (Vercel project `sentinel-aml`). Each push to main redeploys. The absolute URL is also in index.html (canonical, og:url, og:image) and in README.md: update all three if the domain changes.
- Link preview: `site/public/og.png` (2400x1260: the hero laid out at 1200x630, captured at 2x) is a capture of the hero made by `node scripts/og-image.mjs` against `npx vite preview --port 4173`. Regenerate it after changing the hero or the numbers it shows. Then raise the `?v=` number on og:image in index.html: LinkedIn caches the image by its URL, and the Post Inspector does not refresh an image whose URL is unchanged.
- Static build on Vercel: Root Directory `site`, Vite preset. The site reads ../results/metrics.json, so the Vercel setting "Include files outside the Root Directory" must stay on. `site/vercel.json` sets the CSP and security headers; a new external resource (font CDN, analytics, embeds) needs a CSP change.
- Keep the bundle light; no backend.
