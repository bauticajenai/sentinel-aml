"""Sanity checks for the headline results (v3). Answers:

1. Fair baseline: rules with thresholds and combination tuned on validation.
2. Ablation: what each feature group adds (transfer only -> + behaviour ->
   + own-profile deviation -> + network patterns -> + neighbour risk), and
   whether 'weekday' helps.
3. Shuffled labels: with random labels the model must fail; if it still
   scores, something leaks the answer.
4. Stability across 3 random seeds.

Uses default parameters (no tuning) so every row is comparable and fast.

    python verify.py --synthetic
    python verify.py --ibm HI-Small_Trans.csv [--nrows N]
"""
import argparse
import pathlib
import time

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score

from sentinel.data import load_ibm, temporal_split
from sentinel.features import TRANSFER_ONLY, build_features
from sentinel.model import best_f1_threshold, predict, scores, train
from sentinel.pipeline import NEIGHBOUR, neighbour_features, stage1_scores
from sentinel.rules import apply_rules, tune_rules
from sentinel.synthetic import generate

ap = argparse.ArgumentParser()
g = ap.add_mutually_exclusive_group(required=True)
g.add_argument("--synthetic", action="store_true")
g.add_argument("--ibm")
ap.add_argument("--nrows", type=int)
ap.add_argument("--out", default="reports_verify")
a = ap.parse_args()
out = pathlib.Path(a.out); out.mkdir(exist_ok=True)
t0 = time.time()

df = generate() if a.synthetic else load_ibm(a.ibm, a.nrows)
X = build_features(df)
tr, va, te = temporal_split(df)
tr_i, va_i, te_i = tr.index.to_numpy(), va.index.to_numpy(), te.index.to_numpy()
y = df.label.to_numpy()
yte = y[te_i]

PROFILE = ["src_hist_cnt_30d", "amount_vs_src_usual", "src_spike_7d_vs_30d", "amount_vs_dst_usual_in",
           "dst_spike_7d_vs_30d", "src_new_receiver_share_7d", "dst_new_sender_share_7d"]
NETWORK = ["pass_through", "amount_vs_recent_in", "src_new_senders_48h", "src_new_receivers_48h",
           "gather_scatter", "reverse_edge_7d", "two_hop_return_72h", "two_hop_forward_72h",
           "three_hop_return_72h"]
BASE = [c for c in X.columns if c != "weekday"]
BEHAVIOUR = [c for c in BASE if c not in TRANSFER_ONLY + PROFILE + NETWORK]
s1, _ = stage1_scores(X, y, tr_i, va_i, BASE, log=lambda s: None)
XF = pd.concat([X, neighbour_features(df, s1)], axis=1)
log = []


def say(s=""):
    print(s, flush=True)
    log.append(s)


def fit_eval(cols, y_train=None, seed=7):
    yt = y[tr_i] if y_train is None else y_train
    m = train(XF.loc[tr_i, cols], yt, XF.loc[va_i, cols], y[va_i], seed=seed)
    thr = best_f1_threshold(y[va_i], predict(m, XF.loc[va_i, cols]))
    p = predict(m, XF.loc[te_i, cols])
    s = scores(yte, p >= thr)
    s["pr_auc"] = average_precision_score(yte, p)
    return s


def line(name, s):
    return (f"| {name} | {s['alerts']:,} | {s['caught']:,} | {s['precision']:.1%} | "
            f"{s['recall']:.1%} | {s['f1']:.3f} | {s.get('pr_auc', float('nan')):.3f} |")


r_params, r_combo = tune_rules(X.loc[va_i], y[va_i])
rules = scores(yte, apply_rules(X.loc[te_i], r_params, r_combo)[0]["any"])

transfer = [c for c in TRANSFER_ONLY if c != "weekday"]
steps = [("Transfer only", transfer),
         ("+ recent behaviour", transfer + BEHAVIOUR),
         ("+ own-profile deviation", transfer + BEHAVIOUR + PROFILE),
         ("+ network patterns", transfer + BEHAVIOUR + PROFILE + NETWORK),
         ("+ neighbour risk (full model)", BASE + NEIGHBOUR)]
abl = {name: fit_eval(cols) for name, cols in steps}
full = abl["+ neighbour risk (full model)"]
with_weekday = fit_eval(BASE + ["weekday"] + NEIGHBOUR)
seed_f1 = [full["f1"]] + [fit_eval(BASE + NEIGHBOUR, seed=s)["f1"] for s in (11, 23)]
shuf = fit_eval(BASE + NEIGHBOUR, y_train=np.random.default_rng(0).permutation(y[tr_i]))

say("# Verification report (v3)\n")
say(f"Test set: {len(te_i):,} transfers, {int(yte.sum()):,} laundering ({yte.mean():.3%}). "
    "Default parameters, no tuning.\n")
say("## Fair baseline and ablation\n")
say("| Method | Alerts | Caught | Precision | Recall | F1 | PR-AUC |")
say("|---|---|---|---|---|---|---|")
say(line(f"Rules tuned on validation ({', '.join(r_combo)})", rules))
for name, s in abl.items():
    say(line(f"Model: {name}", s))
say(line("Model: full + weekday", with_weekday))
say(line("Model trained on shuffled labels (must fail)", shuf))
say("\n## Verdicts\n")
say(f"- Leakage check: shuffled-label PR-AUC {shuf['pr_auc']:.4f} vs base rate {yte.mean():.4f} -> "
    + ("PASS (the model learns nothing from random labels)" if shuf["pr_auc"] < 3 * yte.mean() + 0.005
       else "FAIL (something leaks the answer: investigate)"))
say(f"- Model vs fair rules: {full['caught'] / max(1, rules['caught']):.1f}x the laundering caught, "
    f"F1 {full['f1']:.3f} vs {rules['f1']:.3f}, "
    f"{rules['alerts_per_true_case']:.1f} vs {full['alerts_per_true_case']:.1f} alerts per true case.")
prev = None
for name, s in abl.items():
    say(f"- {name}: F1 {s['f1']:.3f}" + (f" ({s['f1'] - prev:+.3f})" if prev is not None else ""))
    prev = s["f1"]
say(f"- Weekday: F1 {full['f1']:.3f} without it, {with_weekday['f1']:.3f} with it "
    f"({'keep it out' if with_weekday['f1'] - full['f1'] < 0.01 else 'it helps here, but it is likely a simulator artefact'}).")
say(f"- Stability: F1 {np.mean(seed_f1):.3f} ± {np.std(seed_f1):.3f} over 3 seeds.")
(out / "verify.md").write_text("\n".join(log))
print(f"\nDone in {time.time() - t0:.0f}s -> {out}/verify.md")
