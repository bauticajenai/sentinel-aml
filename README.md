# Sentinel AML

**Live site: [sentinel-aml-eta.vercel.app](https://sentinel-aml-eta.vercel.app/)**: interactive demo, results and verification.

A money-laundering detector that looks at the network of accounts, not single transfers. On IBM's synthetic AML benchmark (HI-Small, ~5M transfers), the model needs **1.2 alerts per real laundering case**, against **17.1** for compliance rules tuned on the same data, with a minority-class **F1 of 0.607** and **PR-AUC of 0.631** on a held-out final time period.

## Results (test period: last 20% of the timeline, 1,015,882 transfers, 0.177% laundering)

| Method | Alerts | Caught | Precision | Recall | F1 | Alerts per true case |
|---|---|---|---|---|---|---|
| Rules, written by hand | 8,554 | 90 | 1.1% | 5.0% | 0.017 | 95.0 |
| Rules, tuned on validation (fair baseline) | 4,162 | 244 | 5.9% | 13.6% | 0.082 | 17.1 |
| **Model** | **966** | **839** | **86.9%** | **46.7%** | **0.607** | **1.2** |
| Model, top 0.5% of transfers reviewed | 5,079 | 1,314 | 25.9% | 73.1% | 0.382 | 3.9 |

By account (what an investigator opens): the model flags 1,075 accounts, 904 of them involved in laundering (84.1% precision, 41.1% of the 2,201 laundering accounts).

| Version | What changed | F1 | PR-AUC |
|---|---|---|---|
| v1 | Transfer and short-window behaviour features | 0.133 | 0.043 |
| v2 | USD conversion, removed a drifting feature, network features | 0.455 | 0.392 |
| v3 | Own-profile deviation, gather-scatter, neighbour risk, tuning | 0.607 | 0.631 |

For context, the published result with IBM's Graph Feature Preprocessor + XGBoost on HI-Small is F1 0.632 (average of 5 runs); this is a single tuned run, so it is comparable, not better.

## Verification

- **Leakage test:** trained on shuffled labels, the model scores PR-AUC 0.0018, exactly the random base rate. Pass.
- **Fair baseline:** rule thresholds and combinations searched on validation data, like the model's threshold.
- **Ablation** (default parameters): transfer only 0.212 → + behaviour 0.447 → + own-profile deviation 0.412 (PR-AUC 0.347 → 0.427) → + network 0.485 → + neighbour risk 0.548.
- **Stability:** F1 0.529 ± 0.018 over 3 seeds (untuned).

All numbers: [`results/metrics.json`](results/metrics.json).

## How it works

Features are computed only from transfers before the one being scored: the transfer itself; recent behaviour of sender and receiver; deviation from each account's own usual profile (following the EU AMLA monitoring guidelines); network patterns (pass-through, gather-scatter, return paths, scatter-gather); and neighbour risk from a first-stage model (out-of-fold on training data). LightGBM, tuned with Optuna; threshold chosen on validation; SHAP reasons for every alert. The model ranks and explains; a human analyst decides.

Run it: open `model/sentinel_aml.ipynb` in Kaggle, add the dataset, *Run All*.

## Limitations and next steps

- Synthetic data: payment format and amount carry much of the signal and may reflect simulator choices.
- 4-account cycles were skipped on HI-Small (memory cap); cycles are counted up to 3 accounts.
- Short hyperparameter search; single tuned run.
- Next: compute longer cycles, longer tuning, a graph neural network for comparison, real data from a partner institution.

## Data

[IBM Transactions for Anti Money Laundering (AML)](https://www.kaggle.com/datasets/ealtman2019/ibm-transactions-for-anti-money-laundering-aml), synthetic, CDLA-Sharing-1.0.
