"""Feature engineering in four groups: the transfer itself, the account's recent
behaviour, the account's deviation from its OWN usual profile, and the network
around it. (A fifth group, neighbour risk, needs a first model: see pipeline.py.)

Every feature is computed only from transfers that happened strictly BEFORE the
one being scored. Using later information would leak the answer and inflate
the results (a classic, silent mistake). tests/ checks this.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

THRESHOLD = 10_000  # USD reporting threshold

TRANSFER_ONLY = ["log_amount", "near_threshold", "round_amount", "hour", "weekday",
                 "cross_bank", "cross_currency", "fmt", "currency"]


def window_agg(ev_key, ev_ts, ev_val, q_key, q_ts, window: str) -> np.ndarray:
    """For each query (key, time), sum and count of events with the same key
    in [time - window, time). Uses running totals + as-of joins, so it scales
    to millions of rows."""
    ev = pd.DataFrame({"k": np.asarray(ev_key), "ts": np.asarray(ev_ts),
                       "v": np.asarray(ev_val, dtype=float)}).sort_values("ts", kind="stable")
    ev["cs"] = ev.groupby("k")["v"].cumsum()
    ev["cn"] = ev.groupby("k").cumcount() + 1
    ev = ev[["k", "ts", "cs", "cn"]]
    q = pd.DataFrame({"k": np.asarray(q_key), "i": np.arange(len(q_key))})
    q_ts = pd.Series(np.asarray(q_ts))

    def upto(t):
        qq = q.assign(ts=t.values).sort_values("ts", kind="stable")
        m = pd.merge_asof(qq, ev, on="ts", by="k", allow_exact_matches=False)
        return m.sort_values("i")[["cs", "cn"]].fillna(0).to_numpy()

    return upto(q_ts) - upto(q_ts - pd.Timedelta(window))


def vocab(df: pd.DataFrame) -> dict:
    """Category lists fixed from the training dataset, so another file (e.g.
    LI-Small for the generalisation test) gets the same codes."""
    return {"fmt": sorted(df.fmt.unique()), "currency": sorted(df.currency.unique())}


def build_features(df: pd.DataFrame, voc: dict | None = None) -> pd.DataFrame:
    df = df.reset_index(drop=True)
    voc = voc or vocab(df)
    f = pd.DataFrame(index=df.index)
    one = np.ones(len(df))

    # 1 — The transfer itself
    f["log_amount"] = np.log1p(df.amount)
    f["near_threshold"] = df.amount.between(0.8 * THRESHOLD, THRESHOLD, inclusive="left").astype(int)
    f["currency"] = pd.Categorical(df.currency, categories=voc["currency"]).codes
    f["round_amount"] = (df.amount % 1000 == 0).astype(int)
    f["hour"] = df.ts.dt.hour
    f["weekday"] = df.ts.dt.dayofweek
    f["cross_bank"] = df.cross_bank
    f["cross_currency"] = df.cross_currency
    f["fmt"] = pd.Categorical(df.fmt, categories=voc["fmt"]).codes

    # 2 — Recent behaviour of sender and receiver
    s, c = window_agg(df.src, df.ts, df.amount, df.src, df.ts, "24h").T
    f["src_out_amt_24h"], f["src_out_cnt_24h"] = s, c
    s, c = window_agg(df.dst, df.ts, df.amount, df.src, df.ts, "48h").T  # money that just arrived to the sender
    f["src_in_amt_48h"], f["src_in_cnt_48h"] = s, c
    s, c = window_agg(df.dst, df.ts, df.amount, df.dst, df.ts, "48h").T
    f["dst_in_amt_48h"], f["dst_in_cnt_48h"] = s, c
    s, _ = window_agg(df.dst, df.ts, f.near_threshold, df.dst, df.ts, "48h").T
    f["dst_in_near_thr_48h"] = s
    s, c = window_agg(df.src, df.ts, df.amount, df.dst, df.ts, "48h").T
    f["dst_out_amt_48h"], f["dst_out_cnt_48h"] = s, c
    # "New counterparty" = first transfer ever seen between this pair, so
    # summing it approximates the number of distinct counterparties.
    new_pair = (~(df.src + "|" + df.dst).duplicated()).astype(float)
    f["new_pair"] = new_pair
    for who, key in (("src", df.src), ("dst", df.dst)):
        _, f[f"{who}_out_cnt_7d"] = window_agg(df.src, df.ts, one, key, df.ts, "7D").T
        _, f[f"{who}_in_cnt_7d"] = window_agg(df.dst, df.ts, one, key, df.ts, "7D").T
    f["dst_new_senders_7d"], _ = window_agg(df.dst, df.ts, new_pair, df.dst, df.ts, "7D").T
    f["src_new_receivers_7d"], _ = window_agg(df.src, df.ts, new_pair, df.src, df.ts, "7D").T
    # (Account age is deliberately absent: it grows with calendar time, so the
    # test period always looks "older" than training and the scores drift.)

    # 3 — Deviation from the account's OWN usual profile (EU AMLA guidelines:
    # activity "inconsistent with the customer's profile"). Ratios, not raw
    # levels, so they do not drift with time.
    s, c = window_agg(df.src, df.ts, df.amount, df.src, df.ts, "30D").T
    f["src_hist_cnt_30d"] = c
    f["amount_vs_src_usual"] = df.amount / (s / np.maximum(c, 1) + 1)
    f["src_spike_7d_vs_30d"] = f.src_out_cnt_7d / (c / 30 * 7 + 1)
    s, c = window_agg(df.dst, df.ts, df.amount, df.dst, df.ts, "30D").T
    f["amount_vs_dst_usual_in"] = df.amount / (s / np.maximum(c, 1) + 1)
    f["dst_spike_7d_vs_30d"] = f.dst_in_cnt_7d / (c / 30 * 7 + 1)
    f["src_new_receiver_share_7d"] = f.src_new_receivers_7d / (f.src_out_cnt_7d + 1)
    f["dst_new_sender_share_7d"] = f.dst_new_senders_7d / (f.dst_in_cnt_7d + 1)

    # 4 — Network patterns
    # Pass-through: is the sender forwarding money it just received?
    f["pass_through"] = (f.src_out_amt_24h + df.amount) / (f.src_in_amt_48h + 1)
    f["amount_vs_recent_in"] = df.amount / (f.src_in_amt_48h + 1)
    # Gather-scatter: the sender just collected from many new accounts and is
    # now paying out to many new accounts.
    gin, _ = window_agg(df.dst, df.ts, new_pair, df.src, df.ts, "48h").T
    gout, _ = window_agg(df.src, df.ts, new_pair, df.src, df.ts, "48h").T
    f["src_new_senders_48h"], f["src_new_receivers_48h"] = gin, gout
    f["gather_scatter"] = np.minimum(gin, gout)
    # Return flow: has the receiver sent money back to this sender recently?
    _, c = window_agg(df.src + "|" + df.dst, df.ts, one, df.dst + "|" + df.src, df.ts, "7D").T
    f["reverse_edge_7d"] = c
    # Cycles of 3 (dst -> X -> src) and 4 accounts (dst -> X -> Y -> src), and
    # scatter-gather (src -> X -> dst), completed before this transfer.
    ret2, fwd2, ret3 = path_counts(df, "72h")
    f["two_hop_return_72h"], f["two_hop_forward_72h"], f["three_hop_return_72h"] = ret2, fwd2, ret3
    return f


def path_counts(df: pd.DataFrame, window: str, min_amount=1000, max_mid_degree=500,
                max_rows=40_000_000):
    """Counts short paths that close around each transfer src -> dst within the
    window, using only legs completed before it:
      ret2: dst -> X -> src        (3-account cycle)
      fwd2: src -> X -> dst        (scatter-gather)
      ret3: dst -> X -> Y -> src   (4-account cycle)
    Small transfers and very busy hubs (payment processors, big merchants) are
    skipped as intermediates so the joins stay tractable; if a join would still
    be too large, that feature is left at zero with a warning."""
    w = pd.Timedelta(window)
    codes, _ = pd.factorize(pd.concat([df.src, df.dst], ignore_index=True))
    n = len(df)
    e = pd.DataFrame({"i": np.arange(n), "s": codes[:n], "d": codes[n:], "t": df.ts.to_numpy()})
    deg = np.bincount(codes)
    ok = df.amount.ge(min_amount).to_numpy()
    mid_ok = ok & (deg[e.d.to_numpy()] <= max_mid_degree)
    first = e[mid_ok]  # leg whose end is an intermediate
    legs = e[ok]

    # Two-leg paths a -> X -> b
    p2 = first.merge(legs, left_on="d", right_on="s", suffixes=("1", "2"))
    p2 = p2[(p2.t2 >= p2.t1) & (p2.t2 - p2.t1 <= w) & (p2.s1 != p2.d2)]
    p2 = p2[["s1", "d1", "d2", "t1", "t2"]].rename(columns={"s1": "a", "d1": "x", "d2": "b"})

    def count(paths, start, end, t_first, t_last):
        m = e.merge(paths, left_on=[start, end], right_on=["a", "b"])
        m = m[(m[t_last] < m.t) & (m.t - m[t_first] <= w)]
        out = np.zeros(n)
        cnt = m.groupby("i").size()
        out[cnt.index.to_numpy()] = cnt.to_numpy()
        return out

    ret2 = count(p2, "d", "s", "t1", "t2")
    fwd2 = count(p2, "s", "d", "t1", "t2")

    # Three-leg paths a -> X -> Y -> b, built from two-leg paths whose end Y is
    # itself a small intermediate.
    ret3 = np.zeros(n)
    p2_mid = p2[deg[p2.b.to_numpy()] <= max_mid_degree]
    est = int(np.bincount(legs.s, minlength=len(deg))[p2_mid.b.to_numpy()].sum())
    if est > max_rows:
        print(f"three_hop_return skipped: ~{est:,} candidate paths exceeds max_rows={max_rows:,}")
    else:
        p3 = p2_mid.merge(legs, left_on="b", right_on="s")
        p3 = p3[(p3.t >= p3.t2) & (p3.t - p3.t1 <= w) & (p3.d != p3.x) & (p3.d != p3.b) & (p3.a != p3.b)]
        p3 = p3[["a", "d", "t1", "t"]].rename(columns={"d": "b", "t": "t3"})
        ret3 = count(p3, "d", "s", "t1", "t3")
    return ret2, fwd2, ret3
