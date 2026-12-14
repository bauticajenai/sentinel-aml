"""Two-stage model.

Stage 1 scores every transfer from its own features. Stage 2 adds "neighbour
risk": how suspicious the PAST transfers around the sender and receiver looked
to stage 1 (guilt by association). On training rows, stage-1 scores are
out-of-fold (each time block is scored by a model that never saw it), so stage 2
does not learn from overconfident, memorised scores.
"""
from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd

from .features import window_agg
from .model import PARAMS, train

NEIGHBOUR = ["src_in_risk_7d", "src_out_risk_7d", "dst_in_risk_7d", "dst_out_risk_7d",
             "src_risky_in_7d", "dst_risky_in_7d", "dst_risky_out_7d"]
STAGE1 = dict(learning_rate=0.1, num_leaves=63)


def neighbour_features(df: pd.DataFrame, s1: np.ndarray, hi=0.5) -> pd.DataFrame:
    """Mean stage-1 score of the transfers each account sent / received in the
    previous 7 days, and how many of them scored above `hi`."""
    n = pd.DataFrame(index=df.index)
    risky = (s1 >= hi).astype(float)
    for name, ev_key, q_key in (("src_in", df.dst, df.src), ("src_out", df.src, df.src),
                                ("dst_in", df.dst, df.dst), ("dst_out", df.src, df.dst)):
        s, c = window_agg(ev_key, df.ts, s1, q_key, df.ts, "7D").T
        n[f"{name}_risk_7d"] = s / np.maximum(c, 1)
    n["src_risky_in_7d"], _ = window_agg(df.dst, df.ts, risky, df.src, df.ts, "7D").T
    n["dst_risky_in_7d"], _ = window_agg(df.dst, df.ts, risky, df.dst, df.ts, "7D").T
    n["dst_risky_out_7d"], _ = window_agg(df.src, df.ts, risky, df.dst, df.ts, "7D").T
    return n


def stage1_scores(X, y, tr_idx, va_idx, cols, folds=4, log=print):
    """Out-of-fold scores on training rows; a model on all training rows
    scores everything after it. Returns (scores for every row, full model)."""
    s1 = np.zeros(len(X))
    blocks = np.array_split(np.asarray(tr_idx), folds)  # contiguous time blocks
    for k, blk in enumerate(blocks):
        fit_idx = np.concatenate([b for j, b in enumerate(blocks) if j != k])
        m = train(X.loc[fit_idx, cols], y[fit_idx], X.loc[va_idx, cols], y[va_idx], params=STAGE1, rounds=600)
        s1[blk] = m.predict(X.loc[blk, cols], num_iteration=m.best_iteration)
        log(f"  stage 1, fold {k + 1}/{folds} done")
    full = train(X.loc[tr_idx, cols], y[tr_idx], X.loc[va_idx, cols], y[va_idx], params=STAGE1, rounds=600)
    rest = np.setdiff1d(np.arange(len(X)), tr_idx)
    s1[rest] = full.predict(X.loc[rest, cols], num_iteration=full.best_iteration)
    return s1, full


def tune(Xtr, ytr, Xva, yva, trials=20, timeout=900, neg_sample=0.25, seed=7, log=print):
    """Optuna search on a training subsample (all laundering rows + a share of
    the legitimate ones) to keep it fast; scored by validation PR-AUC."""
    import optuna
    from sklearn.metrics import average_precision_score
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    rng = np.random.default_rng(seed)
    keep = (ytr == 1) | (rng.random(len(ytr)) < neg_sample)
    Xs, ys = Xtr[keep], ytr[keep]

    def objective(trial):
        p = dict(learning_rate=trial.suggest_float("learning_rate", 0.02, 0.2, log=True),
                 num_leaves=trial.suggest_int("num_leaves", 15, 255, log=True),
                 min_child_samples=trial.suggest_int("min_child_samples", 10, 300, log=True),
                 feature_fraction=trial.suggest_float("feature_fraction", 0.5, 1.0),
                 lambda_l2=trial.suggest_float("lambda_l2", 1e-3, 30, log=True),
                 scale_pos_weight=trial.suggest_float("scale_pos_weight", 1, 12))
        m = train(Xs, ys, Xva, yva, params=p, rounds=1500)
        return average_precision_score(yva, m.predict(Xva, num_iteration=m.best_iteration))

    study = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=seed))
    study.optimize(objective, n_trials=trials, timeout=timeout)
    log(f"  tuning: {len(study.trials)} trials, best validation PR-AUC {study.best_value:.3f}")
    return study.best_params
