"""Synthetic transactions in the standard schema, for testing the pipeline
end to end without the Kaggle download. Results on this data are optimistic:
report numbers from the IBM dataset, not from here."""
from __future__ import annotations

import numpy as np
import pandas as pd

FORMATS = ["ACH", "Wire", "Credit Card", "Cheque", "Cash", "Bitcoin"]


def generate(n_accounts=6000, n_legit=250_000, days=30, n_fanin=60,
             n_cycles=60, n_scatter=50, seed=7) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    start = pd.Timestamp("2026-01-01")
    span = days * 24 * 3600
    accts = np.array([f"{rng.integers(10, 99)}_{i:06d}" for i in range(n_accounts)])
    rows = []

    # Legitimate activity. Activity is skewed: some accounts (merchants,
    # employers) are much busier, which creates honest fan-in and fan-out.
    w = rng.pareto(1.3, n_accounts) + 1
    w /= w.sum()
    src = rng.choice(n_accounts, n_legit, p=w)
    dst = rng.choice(n_accounts, n_legit, p=w)
    same = src == dst
    dst[same] = (dst[same] + 1) % n_accounts
    amt = np.round(np.exp(rng.normal(6.0, 1.6, n_legit)), 2)
    # Honest near-threshold payments (rent, tuition, payroll) so the
    # "just under $10k" signal alone is not a giveaway.
    honest = rng.random(n_legit) < 0.004
    amt[honest] = rng.uniform(8000, 9999, honest.sum()).round(2)
    # Honest large payments (suppliers, property, B2B) so size alone is no giveaway.
    big = rng.random(n_legit) < 0.03
    amt[big] = np.round(np.exp(rng.normal(10.3, 0.8, big.sum())), 2)
    secs = rng.uniform(0, span, n_legit)
    for s, d, a, t in zip(src, dst, amt, secs):
        rows.append((t, accts[s], accts[d], a, 0, "legit"))
    # Honest back-and-forth (friends, intra-group transfers).
    for _ in range(n_legit // 200):
        a, b = rng.choice(n_accounts, 2, replace=False)
        t = rng.uniform(0, span - 86400 * 3)
        x = float(np.round(np.exp(rng.normal(5, 1)), 2))
        rows.append((t, accts[a], accts[b], x, 0, "legit"))
        rows.append((t + rng.uniform(3600, 86400 * 3), accts[b], accts[a], x * rng.uniform(.5, 1.2), 0, "legit"))

    def t0():
        return rng.uniform(0, span - 86400 * 2.5)

    # Fan-in with structuring -> mule -> exit.
    for _ in range(n_fanin):
        k = rng.integers(5, 11)
        ids = rng.choice(n_accounts, k + 2, replace=False)
        mule, exit_, senders = ids[0], ids[1], ids[2:]
        t, total = t0(), 0.0
        for s in senders:
            a = float(rng.uniform(8200, 9990))
            total += a
            rows.append((t + rng.uniform(0, 40 * 3600), accts[s], accts[mule], round(a, 2), 1, "fan_in"))
        rows.append((t + 44 * 3600, accts[mule], accts[exit_], round(total * rng.uniform(.9, .97), 2), 1, "fan_in"))

    # Cycles: money returns to the origin, minus a small fee per hop.
    for _ in range(n_cycles):
        k = rng.integers(3, 7)
        ids = rng.choice(n_accounts, k, replace=False)
        t, a = t0(), float(rng.uniform(15000, 120000))
        for i in range(k):
            t += rng.uniform(1, 12) * 3600
            rows.append((t, accts[ids[i]], accts[ids[(i + 1) % k]], round(a, 2), 1, "cycle"))
            a *= rng.uniform(.95, .995)

    # Scatter-gather: one source splits money across intermediaries,
    # which all forward it to one sink.
    for _ in range(n_scatter):
        k = rng.integers(4, 9)
        ids = rng.choice(n_accounts, k + 2, replace=False)
        srcA, sink, mids = ids[0], ids[1], ids[2:]
        t, a = t0(), float(rng.uniform(20000, 90000))
        part = a / k
        for m in mids:
            t1 = t + rng.uniform(0, 6) * 3600
            rows.append((t1, accts[srcA], accts[m], round(part * rng.uniform(.95, 1.05), 2), 1, "scatter_gather"))
            rows.append((t1 + rng.uniform(6, 30) * 3600, accts[m], accts[sink], round(part * rng.uniform(.9, .98), 2), 1, "scatter_gather"))

    df = pd.DataFrame(rows, columns=["sec", "src", "dst", "amount", "label", "typology"])
    n = len(df)
    df["ts"] = start + pd.to_timedelta(df.sec.round(-1), unit="s")
    df["currency"] = np.where(rng.random(n) < .8, "US Dollar", rng.choice(["Euro", "Yuan", "Yen"], n))
    df["fmt"] = rng.choice(FORMATS, n, p=[.35, .2, .25, .1, .07, .03])
    df.loc[df.label == 1, "currency"] = "US Dollar"  # one laundering chain stays in one currency
    df["cross_bank"] = (df.src.str[:2] != df.dst.str[:2]).astype(int)
    df["cross_currency"] = (rng.random(n) < .03).astype(int)
    cols = ["ts", "src", "dst", "amount", "currency", "fmt", "cross_bank", "cross_currency", "label", "typology"]
    return df[cols].sort_values("ts", kind="stable").reset_index(drop=True)
