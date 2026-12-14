"""Sentinel AML v3 — end-to-end pipeline.

    python run.py --synthetic                         # test everything, ~1-2 min
    python run.py --ibm HI-Small_Trans.csv            # real benchmark
    python run.py --ibm HI-Small_Trans.csv --extra-test LI-Small_Trans.csv
    options: --nrows N, --tune-trials 20 (0 = skip), --drop weekday (default)
"""
import argparse
import json
import pathlib
import time

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import precision_recall_curve

from sentinel.data import load_ibm, temporal_split
from sentinel.features import build_features, vocab
from sentinel.model import account_scores, best_f1_threshold, evaluate, explain, predict, scores, train
from sentinel.pipeline import NEIGHBOUR, neighbour_features, stage1_scores, tune
from sentinel.rules import apply_rules, rule_flags, tune_rules
from sentinel.synthetic import generate

ap = argparse.ArgumentParser()
g = ap.add_mutually_exclusive_group(required=True)
g.add_argument("--synthetic", action="store_true")
g.add_argument("--ibm")
ap.add_argument("--nrows", type=int)
ap.add_argument("--extra-test", help="another IBM file to test generalisation, e.g. LI-Small_Trans.csv")
ap.add_argument("--tune-trials", type=int, default=20)
ap.add_argument("--tune-minutes", type=float, default=15)
ap.add_argument("--drop", nargs="*", default=["weekday"],
                help="features to leave out (weekday by default: a simulator artefact)")
ap.add_argument("--out", default="reports")
a = ap.parse_args()
out = pathlib.Path(a.out); out.mkdir(exist_ok=True)
clock = time.time()


def log(s):
    print(f"[{time.time() - clock:5.0f}s] {s}", flush=True)


# 1. Data and features ----------------------------------------------------
df = generate() if a.synthetic else load_ibm(a.ibm, a.nrows)
log(f"{len(df):,} transfers, {df.label.mean():.3%} laundering, {df.ts.min():%Y-%m-%d} to {df.ts.max():%Y-%m-%d}")
voc = vocab(df)
X = build_features(df, voc)
base_cols = [c for c in X.columns if c not in set(a.drop)]
log(f"features ready: {len(base_cols)} base features (dropped: {', '.join(a.drop) or 'none'})")
tr, va, te = temporal_split(df)
tr_i, va_i, te_i = tr.index.to_numpy(), va.index.to_numpy(), te.index.to_numpy()
y = df.label.to_numpy()

# 2. Stage 1 + neighbour risk ---------------------------------------------
s1, stage1 = stage1_scores(X, y, tr_i, va_i, base_cols, log=log)
XF = pd.concat([X[base_cols], neighbour_features(df, s1)], axis=1)
cols = list(XF.columns)
log(f"neighbour-risk features added: {len(cols)} features in total")

# 3. Hyperparameter search -------------------------------------------------
best_params = {}
if a.tune_trials > 0:
    best_params = tune(XF.loc[tr_i], y[tr_i], XF.loc[va_i], y[va_i], trials=a.tune_trials,
                       timeout=a.tune_minutes * 60, log=log)
    log(f"best parameters: {best_params}")

# 4. Final model, threshold on validation ----------------------------------
model = train(XF.loc[tr_i], y[tr_i], XF.loc[va_i], y[va_i], params=best_params)
thr = best_f1_threshold(y[va_i], predict(model, XF.loc[va_i]))
p_te = predict(model, XF.loc[te_i])
log(f"final model trained ({model.best_iteration} trees), threshold {thr:.3f}")

# 5. Baselines and evaluation ---------------------------------------------
rules_orig = rule_flags(X.loc[te_i])
r_params, r_combo = tune_rules(X.loc[va_i], y[va_i])
rules_tuned, rule_parts = apply_rules(X.loc[te_i], r_params, r_combo)
log(f"rules tuned on validation: {', '.join(r_combo)} {r_params}")
typ = te.typology if "typology" in te else None
res = evaluate(p_te, y[te_i], thr, rules_tuned, typ)
res["rules_original"] = scores(y[te_i], rules_orig["any"])
res["threshold"], res["n_test"], res["params"] = thr, int(len(te_i)), best_params
res["rules_tuned_config"] = {"params": r_params, "combo": r_combo}
res["accounts_model"] = account_scores(te, y[te_i], p_te >= thr)
res["accounts_rules"] = account_scores(te, y[te_i], rules_tuned["any"])

# 6. Generalisation test on another dataset --------------------------------
if a.extra_test:
    df2 = load_ibm(a.extra_test, a.nrows)
    X2 = build_features(df2, voc)
    s1_2 = predict(stage1, X2[base_cols])
    XF2 = pd.concat([X2[base_cols], neighbour_features(df2, s1_2)], axis=1)[cols]
    p2 = predict(model, XF2)
    y2 = df2.label.to_numpy()
    res["extra_test"] = {"file": pathlib.Path(a.extra_test).name, "n": int(len(df2)),
                         **evaluate(p2, y2, thr), "accounts_model": account_scores(df2, y2, p2 >= thr)}
    log(f"generalisation test on {res['extra_test']['file']} done")

# 7. Report ------------------------------------------------------------------
def row(name, s):
    return (f"| {name} | {s['alerts']:,} | {s['caught']:,} | {s['missed']:,} | "
            f"{s['precision']:.1%} | {s['recall']:.1%} | {s['f1']:.3f} | {s['alerts_per_true_case']:.1f} |")


def arow(name, s):
    return (f"| {name} | {s['accounts_flagged']:,} | {s['caught']:,} of {s['laundering_accounts']:,} | "
            f"{s['precision']:.1%} | {s['recall']:.1%} | {s['f1']:.3f} |")


imp = pd.Series(model.feature_importance("gain"), index=cols).sort_values(ascending=False)
alerts = np.where(p_te >= thr)[0]
top_alerts = alerts[np.argsort(-p_te[alerts])][:5] if len(alerts) else []
ex = explain(model, XF.loc[te_i].reset_index(drop=True), top_alerts) if len(top_alerts) else []
L = ["# Sentinel AML v3: results on the test period", "",
     f"Test set: {res['n_test']:,} transfers, base rate {res['base_rate']:.3%}. "
     f"Model PR-AUC: {res['pr_auc']:.3f} (random = {res['base_rate']:.4f}). "
     f"Threshold (chosen on validation): {thr:.3f}. Features: {len(cols)}.", "",
     "## Transfers", "",
     "| Method | Alerts | Caught | Missed | Precision | Recall | F1 | Alerts per true case |",
     "|---|---|---|---|---|---|---|---|",
     row("Rules, written by hand", res["rules_original"]),
     row("Rules, tuned on validation (fair baseline)", res["rules"]),
     row("Model", res["model"]),
     row("Model, top 0.1% reviewed", res["model_top_0.1%"]),
     row("Model, top 0.5% reviewed", res["model_top_0.5%"]), "",
     f"Tuned rules: {', '.join(r_combo)}; (fan-in k, pass-through low, min inflows, min USD) = {r_params}.", "",
     "## Accounts (what an investigator opens)", "",
     "| Method | Accounts flagged | Laundering accounts caught | Precision | Recall | F1 |",
     "|---|---|---|---|---|---|",
     arow("Rules, tuned", res["accounts_rules"]), arow("Model", res["accounts_model"]), ""]
if "extra_test" in res:
    e = res["extra_test"]
    L += [f"## Generalisation: trained on {pathlib.Path(a.ibm).name}, tested on {e['file']}", "",
          f"{e['n']:,} transfers, base rate {e['base_rate']:.3%}, PR-AUC {e['pr_auc']:.3f}, same threshold.", "",
          "| Method | Alerts | Caught | Missed | Precision | Recall | F1 | Alerts per true case |",
          "|---|---|---|---|---|---|---|---|", row("Model", e["model"]), ""]
if "recall_by_typology" in res:
    L += ["## Recall by typology", "", "| Typology | Cases | Tuned rules | Model |", "|---|---|---|---|"]
    L += [f"| {k} | {v['n']} | {v['rules']:.0%} | {v['model']:.0%} |" for k, v in res["recall_by_typology"].items()]
    L += [""]
if best_params:
    L += ["## Tuned parameters", "", "- " + "\n- ".join(f"{k}: {v:.4g}" for k, v in best_params.items()), ""]
L += ["## Most useful features (gain)", ""] + [f"- {k}: {v:,.0f}" for k, v in imp.head(12).items()] + [""]
L += ["## Why the top alerts fired", ""]
for e_ in ex:
    r = te.iloc[e_["row"]]
    L.append(f"- {r.src} -> {r.dst}, {r.amount:,.2f} USD: " +
             "; ".join(f"{n} = {v:,.2f}" for n, v, _ in e_["reasons"]))
(out / "results.md").write_text("\n".join(L))
(out / "results.json").write_text(json.dumps(res, indent=2, default=float))

fig, ax = plt.subplots(figsize=(6.4, 4.4))
pr, rc, _ = precision_recall_curve(y[te_i], p_te)
ax.plot(rc, pr, color="#1aa7c4", lw=2, label=f"Model (PR-AUC {res['pr_auc']:.2f})")
n_fired = np.sum(list(rule_parts.values()), axis=0)
pts = [scores(y[te_i], n_fired >= k) for k in range(1, int(n_fired.max()) + 1)] if n_fired.max() > 0 else []
if pts:
    ax.plot([s["recall"] for s in pts], [s["precision"] for s in pts], "o--", color="#ff3d4f",
            label="Rules: at least 1, 2… fired")
ax.scatter([res["rules"]["recall"]], [res["rules"]["precision"]], marker="s", s=60, color="#ffb347",
           zorder=4, label="Rules tuned on validation")
ax.set_xlabel("Recall (share of laundering caught)")
ax.set_ylabel("Precision (share of alerts that are real)")
ax.set_xlim(0, 1); ax.set_ylim(0, 1.02); ax.grid(alpha=.25); ax.legend(fontsize=9, loc="upper right")
fig.tight_layout(); fig.savefig(out / "pr_curve.png", dpi=150)

print("\n".join(L[:18]))
log(f"done. Full report: {out / 'results.md'}")
