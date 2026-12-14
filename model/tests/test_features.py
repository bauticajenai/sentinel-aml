import numpy as np
import pandas as pd

from sentinel.features import build_features, path_counts, window_agg


def tx(rows):
    df = pd.DataFrame(rows, columns=["h", "src", "dst", "amount"])
    df["ts"] = pd.Timestamp("2026-01-01") + pd.to_timedelta(df.h, unit="h")
    df["currency"], df["fmt"], df["cross_bank"], df["cross_currency"], df["label"] = "US Dollar", "ACH", 0, 0, 0
    return df.drop(columns="h")


def test_window_only_looks_at_the_past():
    ts = pd.Series(pd.to_datetime(["2026-01-01 00:00", "2026-01-01 10:00", "2026-01-03 00:00"]))
    keys = pd.Series(["A", "A", "A"])
    out = window_agg(keys, ts, [1, 2, 4], keys, ts, "24h")
    assert out[:, 0].tolist() == [0, 1, 0]  # 3rd event: the first two are > 24h old
    assert out[:, 1].tolist() == [0, 1, 0]


def test_fan_in_counter():
    df = tx([(h, f"S{h}", "MULE", 9500) for h in range(5)])
    f = build_features(df)
    assert f.near_threshold.tolist() == [1] * 5
    assert f.dst_in_near_thr_48h.tolist() == [0, 1, 2, 3, 4]


def test_reverse_edge_and_two_hop():
    df = tx([(0, "A", "B", 20000), (2, "B", "C", 19500), (4, "C", "A", 19000), (6, "A", "B", 18000)])
    f = build_features(df)
    # C->A closes A->B->C->A, and the second A->B closes B->C->A->B
    ret, fwd, _ = path_counts(df, "72h")
    assert ret.tolist() == [0, 0, 1, 1]
    assert fwd.tolist() == [0, 0, 0, 0]
    assert f.reverse_edge_7d.tolist() == [0, 0, 0, 0]


def test_scatter_gather_path():
    df = tx([(0, "S", "M1", 20000), (1, "M1", "T", 19000), (3, "S", "T", 15000)])
    _, fwd, _ = path_counts(df, "72h")
    assert fwd.tolist() == [0, 0, 1]


def test_no_future_leak_in_any_feature():
    rng = np.random.default_rng(0)
    rows = [(float(h), f"A{rng.integers(5)}", f"A{rng.integers(5, 10)}", float(rng.integers(100, 20000))) for h in range(60)]
    df = tx(rows)
    full = build_features(df)
    cut = build_features(df.iloc[:40])
    # Rows computed with or without the future must be identical (age features excluded:
    # first-seen is the earliest past appearance, which also cannot change).
    pd.testing.assert_frame_equal(full.iloc[:40].drop(columns=["fmt"]), cut.drop(columns=["fmt"]), check_dtype=False)


def test_fx_from_cross_currency_rows():
    from sentinel.data import fx_to_usd
    raw = pd.DataFrame({"amt_paid": ["100", "1000", "50"], "amt_recv": ["110", "7", "50"],
                        "cur_paid": ["Euro", "Yen", "US Dollar"], "cur_recv": ["US Dollar", "US Dollar", "US Dollar"]})
    r = fx_to_usd(raw)
    assert abs(r["Euro"] - 1.1) < 1e-9 and abs(r["Yen"] - 0.007) < 1e-9 and r["US Dollar"] == 1.0


def test_four_account_cycle():
    df = tx([(0, "A", "B", 20000), (2, "B", "C", 19500), (4, "C", "D", 19000), (6, "D", "A", 18500), (8, "A", "B", 18000)])
    ret2, _, ret3 = path_counts(df, "72h")
    # D->A closes A->B->C->D->A (3 legs before it), and so does the last A->B
    assert ret3.tolist() == [0, 0, 0, 1, 1]
    assert ret2.tolist() == [0, 0, 0, 0, 0]


def test_profile_deviation():
    df = tx([(h * 24, "A", f"R{h}", 100) for h in range(10)] + [(250, "A", "R99", 5000)])
    f = build_features(df)
    assert f.amount_vs_src_usual.iloc[-1] > 40  # 5,000 vs a usual 100
    assert f.amount_vs_src_usual.iloc[5] < 1.5
