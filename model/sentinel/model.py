"""Training, threshold choice, evaluation and per-alert explanations."""
from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, precision_recall_curve

# Laundering is a tiny fraction of transfers, so the positives get extra weight
# (scale_pos_weight). A moderate weight works best: the IBM benchmark papers tune
# it in the 6-8 range, and very large weights pile scores up at 1.0.
PARAMS = dict(objective="binary", metric="average_precision", learning_rate=0.05,
              num_leaves=63, min_child_samples=50, feature_fraction=0.8,
              bagging_fraction=0.8, bagging_freq=1, lambda_l2=1.0,
              scale_pos_weight=7.0, verbose=-1, seed=7)


def train(Xtr, ytr, Xva, yva, params=None, rounds=2000, seed=None):
    p = dict(PARAMS, **(params or {}))
    if seed is not None:
        p["seed"] = seed
    dtr, dva = lgb.Dataset(Xtr, ytr), lgb.Dataset(Xva, yva)
    return lgb.train(p, dtr, rounds, valid_sets=[dva],
                     callbacks=[lgb.early_stopping(100, verbose=False)])


def predict(model, X):
    return model.predict(X, num_iteration=model.best_iteration)


def best_f1_threshold(y, p) -> float:
    pr, rc, th = precision_recall_curve(y, p)
    f1 = 2 * pr * rc / np.clip(pr + rc, 1e-9, None)
    return float(th[np.nanargmax(f1[:-1])])


def scores(y, flag) -> dict:
    y, flag = np.asarray(y).astype(bool), np.asarray(flag).astype(bool)
    tp, fp, fn = (y & flag).sum(), (~y & flag).sum(), (y & ~flag).sum()
    p = tp / max(1, tp + fp)
    r = tp / max(1, tp + fn)
    return dict(alerts=int(tp + fp), caught=int(tp), missed=int(fn),
                precision=p, recall=r, f1=2 * p * r / max(1e-9, p + r),
                alerts_per_true_case=(tp + fp) / max(1, tp))


def account_scores(df: pd.DataFrame, y, flag) -> dict:
    """What an investigator sees: accounts, not single transfers. An account is
    'laundering' if it took part in any laundering transfer in the period, and
    'flagged' if it took part in any alert."""
    y, flag = np.asarray(y).astype(bool), np.asarray(flag).astype(bool)
    truth = set(df.src[y]) | set(df.dst[y])
    flagged = set(df.src[flag]) | set(df.dst[flag])
    tp = len(truth & flagged)
    p, r = tp / max(1, len(flagged)), tp / max(1, len(truth))
    return dict(accounts_flagged=len(flagged), laundering_accounts=len(truth), caught=tp,
                precision=p, recall=r, f1=2 * p * r / max(1e-9, p + r))


def evaluate(p, y, threshold, rules: pd.DataFrame | None = None, typology=None) -> dict:
    y = np.asarray(y)
    out = {"model": scores(y, p >= threshold),
           "pr_auc": float(average_precision_score(y, p)), "base_rate": float(np.mean(y))}
    if rules is not None:
        out["rules"] = scores(y, rules["any"])
    # Analyst capacity view: if the team can only review the top 0.1% / 0.5%.
    for q in (0.001, 0.005):
        k = max(1, int(len(p) * q))
        top = np.zeros(len(p), bool)
        top[np.argsort(-p, kind="stable")[:k]] = True
        out[f"model_top_{q:.1%}"] = scores(y, top)
    if typology is not None:
        t = pd.Series(np.asarray(typology))
        out["recall_by_typology"] = {
            name: {"model": float(((p >= threshold) & m).sum() / m.sum()),
                   "rules": float((rules["any"].to_numpy() & m).sum() / m.sum()) if rules is not None else None,
                   "n": int(m.sum())}
            for name in sorted(t[t != "legit"].unique()) for m in [(t == name).to_numpy()]}
    return out


def explain(model, X: pd.DataFrame, idx, top=3):
    """Top features pushing each alert towards 'laundering' (SHAP values,
    built into LightGBM). This is what the analyst reads in the case file."""
    contrib = model.predict(X.iloc[idx], pred_contrib=True, num_iteration=model.best_iteration)[:, :-1]
    cols = X.columns.to_numpy()
    rows = []
    for r, i in zip(contrib, idx):
        order = np.argsort(-r)[:top]
        rows.append({"row": int(i), "reasons": [(cols[j], float(X.iloc[i, j]), float(r[j])) for j in order]})
    return rows
