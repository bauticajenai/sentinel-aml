"""Rule-based baselines: what a typical compliance team would code by hand.

`rule_flags` = rules written once by hand. `tune_rules` = the FAIR baseline:
thresholds and the combination of rules chosen on validation data, exactly as
the model's threshold is. The model has to beat the tuned rules to be worth it.
"""
import itertools

import numpy as np
import pandas as pd

from .model import scores


def rule_flags(f: pd.DataFrame) -> pd.DataFrame:
    r = pd.DataFrame(index=f.index)
    r["fan_in_structuring"] = (f.near_threshold == 1) & (f.dst_in_near_thr_48h >= 3)
    r["pass_through"] = ((f.src_in_cnt_48h >= 3) & f.pass_through.between(0.85, 1.0)
                         & (f.log_amount > np.log1p(5000)))
    r["return_flow"] = (f.reverse_edge_7d > 0) | (f.two_hop_return_72h > 0)
    r["return_flow"] &= f.log_amount > np.log1p(10000)
    r["any"] = r.any(axis=1)
    return r


def rule_set(f, k_fan, pt_lo, pt_cnt, min_amt):
    big = (f.log_amount > np.log1p(min_amt)).to_numpy()
    return {
        "fan_in": ((f.near_threshold == 1) & (f.dst_in_near_thr_48h >= k_fan)).to_numpy(),
        "pass_through": ((f.src_in_cnt_48h >= pt_cnt) & f.pass_through.between(pt_lo, 1.0)).to_numpy() & big,
        "cycle": ((f.reverse_edge_7d > 0) | (f.two_hop_return_72h > 0) | (f.three_hop_return_72h > 0)).to_numpy() & big,
        "scatter_gather": (f.two_hop_forward_72h > 0).to_numpy() & big,
        "gather_scatter": (f.gather_scatter >= k_fan).to_numpy(),
        "unusual_amount": (f.amount_vs_src_usual >= 10 * k_fan).to_numpy() & big,
    }


GRID = list(itertools.product([1, 2, 3, 5], [0.7, 0.85], [2, 3, 5], [1000, 5000, 10000]))


def tune_rules(Xva, yva):
    """Search thresholds and every combination of rules; keep the best F1 on
    validation. Returns (params, combo)."""
    best = None
    for params in GRID:
        rv = rule_set(Xva, *params)
        names = list(rv)
        for r in range(1, len(names) + 1):
            for combo in itertools.combinations(names, r):
                f1 = scores(yva, np.any([rv[n] for n in combo], axis=0))["f1"]
                if best is None or f1 > best[0]:
                    best = (f1, params, combo)
    return best[1], best[2]


def apply_rules(X, params, combo):
    rs = rule_set(X, *params)
    return pd.DataFrame({"any": np.any([rs[n] for n in combo], axis=0)}, index=X.index), rs
