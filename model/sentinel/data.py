"""Loading transactions into one standard schema.

Standard schema (one row per transfer):
    ts, src, dst, amount, currency, fmt, cross_bank, cross_currency, label
plus an optional `typology` column (only the synthetic generator fills it).
"""
from __future__ import annotations

import pandas as pd

STANDARD = ["ts", "src", "dst", "amount", "currency", "fmt",
            "cross_bank", "cross_currency", "label"]

# Column order of the IBM AML CSVs (e.g. HI-Small_Trans.csv). The file has two
# columns literally called "Account", so we rename by position. Check the header
# of your copy first: `head -1 HI-Small_Trans.csv`.
IBM_ORDER = ["ts", "from_bank", "src_acct", "to_bank", "dst_acct",
             "amt_recv", "cur_recv", "amt_paid", "cur_paid", "fmt", "label"]


def load_ibm(path: str, nrows: int | None = None) -> pd.DataFrame:
    raw = pd.read_csv(path, nrows=nrows, dtype=str)
    if raw.shape[1] != len(IBM_ORDER):
        raise ValueError(
            f"Expected {len(IBM_ORDER)} columns, found {raw.shape[1]}: "
            f"{list(raw.columns)}. Adjust IBM_ORDER to match your file.")
    raw.columns = IBM_ORDER
    df = pd.DataFrame({
        "ts": pd.to_datetime(raw.ts, format="mixed"),
        "src": raw.from_bank + "_" + raw.src_acct,
        "dst": raw.to_bank + "_" + raw.dst_acct,
        "amount": raw.amt_paid.astype(float) * fx_to_usd(raw).reindex(raw.cur_paid).to_numpy(),
        "currency": raw.cur_paid,
        "fmt": raw.fmt,
        "cross_bank": (raw.from_bank != raw.to_bank).astype(int),
        "cross_currency": (raw.cur_paid != raw.cur_recv).astype(int),
        "label": raw.label.astype(int),
    })
    return df.sort_values("ts", kind="stable").reset_index(drop=True)


def fx_to_usd(raw: pd.DataFrame) -> pd.Series:
    """USD value of one unit of each currency, inferred from the dataset's own
    cross-currency transfers (amount received / amount paid). Without this,
    10,000 Yen and 10,000 USD look identical to the model."""
    paid, recv = raw.amt_paid.astype(float), raw.amt_recv.astype(float)
    x = raw.cur_paid != raw.cur_recv
    direct = (recv / paid)[x & raw.cur_recv.eq("US Dollar")].groupby(raw.cur_paid[x & raw.cur_recv.eq("US Dollar")]).median()
    inverse = (paid / recv)[x & raw.cur_paid.eq("US Dollar")].groupby(raw.cur_recv[x & raw.cur_paid.eq("US Dollar")]).median()
    rates = direct.combine_first(inverse)
    rates["US Dollar"] = 1.0
    missing = set(raw.cur_paid.unique()) - set(rates.index)
    if missing:
        print("No USD rate found for", sorted(missing), "- left unconverted")
        for c in missing:
            rates[c] = 1.0
    print("FX to USD:", {k: round(v, 4) for k, v in rates.items()})
    return rates


def temporal_split(df: pd.DataFrame, train=0.6, val=0.2):
    """Split by time, never at random: the model must predict the future
    from the past, exactly as it would inside a bank."""
    t1, t2 = df.ts.quantile(train), df.ts.quantile(train + val)
    return df[df.ts < t1], df[(df.ts >= t1) & (df.ts < t2)], df[df.ts >= t2]
