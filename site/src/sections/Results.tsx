import { useState, type ReactNode } from "react";
import { int, num, pct } from "../data/format";
import {
  accounts,
  dataset,
  published,
  reviewedShare,
  ruleName,
  transfers,
  tunedRules,
  v3,
  verification,
} from "../data/metrics";

// Shown only if results/pr_curve.png exists.
const prCurve = Object.values(
  import.meta.glob("../../../results/pr_curve.png", { eager: true, query: "?url", import: "default" }),
)[0] as string | undefined;

const { handRules, tunedRules: rules, model, top01, top05 } = transfers;

type Tone = "model" | "rules" | "rules-dim";
const METHODS: { name: string; row: typeof model; tone: Tone }[] = [
  { name: "Rules, written by hand", row: handRules, tone: "rules-dim" },
  { name: "Rules, tuned (fair baseline)", row: rules, tone: "rules" },
  { name: "Model", row: model, tone: "model" },
];

function Bars({ rows, max }: { rows: { label: string; value: number; display: string; tone: Tone }[]; max: number }) {
  return (
    <ul className="c-bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="c-bar-label">{r.label}</span>
          <span className={`c-bar-value c-num c-${r.tone}`}>{r.display}</span>
          <span className="c-bar-track">
            <span className={`c-bar-fill c-bg-${r.tone}`} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Rows({ rows }: { rows: { label: ReactNode; cells: [string, string][] }[] }) {
  return (
    <div className="c-rows">
      {rows.map((r, i) => (
        <div className="c-row" key={i}>
          <div className="c-row-label">{r.label}</div>
          <dl className="c-row-cells">
            {r.cells.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="c-num">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </div>
  );
}

const ITEMS: { title: string; text: ReactNode; panel: ReactNode }[] = [
  {
    title: "Alerts per real case",
    text: (
      <>
        Every alert costs an analyst's time. The model raises {num(model.alerts_per_true_case, 1)} alerts for each real
        case it finds; tuned rules raise {num(rules.alerts_per_true_case, 1)}, and rules written by hand{" "}
        {num(handRules.alerts_per_true_case, 1)}.
      </>
    ),
    panel: (
      <Bars
        max={handRules.alerts_per_true_case}
        rows={METHODS.map((m) => ({ label: m.name, value: m.row.alerts_per_true_case, display: num(m.row.alerts_per_true_case, 1), tone: m.tone }))}
      />
    ),
  },
  {
    title: "Laundering caught",
    text: (
      <>
        Of the {int(dataset.test_laundering)} laundering transfers in the test period, the model catches{" "}
        {int(model.caught)}. The tuned rules catch {int(rules.caught)}.
      </>
    ),
    panel: (
      <Bars
        max={dataset.test_laundering}
        rows={METHODS.map((m) => ({ label: m.name, value: m.row.caught, display: `${int(m.row.caught)} of ${int(dataset.test_laundering)}`, tone: m.tone }))}
      />
    ),
  },
  {
    title: "By account",
    text: (
      <>
        Investigators open accounts, not single transfers. An account counts as found if it took part in an alert and in
        a laundering transfer.
      </>
    ),
    panel: (
      <Rows
        rows={[accounts.model, accounts.rules].map((a) => ({
          label: <span className={a === accounts.model ? "c-model" : "c-rules"}>{a === accounts.model ? "Model" : "Tuned rules"}</span>,
          cells: [
            ["Found", `${int(a.caught)} of ${int(a.laundering_accounts)}`],
            ["Flagged", int(a.accounts_flagged)],
            ["Precision", pct(a.precision)],
          ],
        }))}
      />
    ),
  },
  {
    title: "Limited review capacity",
    text: (
      <>
        Compliance teams have fixed capacity. Ranking every transfer by the model's score, this is what reviewing only the
        top slice finds: more review catches more, but a smaller share of it is real.
      </>
    ),
    panel: (
      <Rows
        rows={[top01, top05].map((r) => ({
          label: <span className="c-model">Top {reviewedShare(r.method)} reviewed</span>,
          cells: [
            ["Reviewed", int(r.alerts)],
            ["Caught", `${int(r.caught)} (${pct(r.recall)})`],
            ["Real", pct(r.precision)],
          ],
        }))}
      />
    ),
  },
];

export function Results() {
  const [open, setOpen] = useState(0);
  const stats = [
    { value: pct(model.precision), label: "Precision" },
    { value: pct(model.recall), label: "Recall" },
    { value: num(model.f1, 3), label: "F1" },
    { value: num(v3.pr_auc, 3), label: "PR-AUC" },
    { value: num(model.alerts_per_true_case, 1), label: "Alerts per real case" },
  ];

  return (
    <>
      <section className="c-dark c-stats" id="results" aria-labelledby="results-title">
        <div className="c-wrap">
          <h2 id="results-title" className="c-center">
            Measured on a period
            {" "}<br />
            the model never saw.
          </h2>
          <p className="c-lede c-center">
            {int(dataset.test_transfers)} transfers from the final stretch of the timeline, only{" "}
            {int(dataset.test_laundering)} of them laundering ({pct(dataset.test_base_rate, 3)}). The data was split by
            date, never at random.
          </p>
          <ul className="c-stat-row">
            {stats.map((s) => (
              <li key={s.label}>
                <span className="c-stat-value c-num">{s.value}</span>
                <span className="c-stat-label">{s.label}</span>
              </li>
            ))}
          </ul>
          <p className="c-fine c-center c-narrow">
            Precision is the share of flagged transfers that really are laundering; recall, the share of laundering that
            gets flagged. F1 balances the two (1 is perfect). PR-AUC measures how well laundering is ranked above normal
            activity at every threshold; random guessing scores {num(dataset.test_base_rate, 5)}.
          </p>
        </div>
      </section>

      <section className="c-light" aria-labelledby="compare-title">
        <div className="c-wrap c-split">
          <div className="c-split-text">
            <h2 id="compare-title">
              Fewer alerts.
              {" "}<br />
              More laundering caught.
            </h2>
            <p className="c-lede">
              Banks traditionally flag transfers with fixed rules. For a fair comparison the rules were tuned too, on the
              same validation data used to set the model's threshold. The best combination found was{" "}
              <span className="c-rules-ink">{tunedRules.combo.map(ruleName).join(" + ")}</span>.
            </p>
            <ul className="c-acc">
              {ITEMS.map((it, i) => (
                <li key={it.title} className={open === i ? "is-open" : undefined}>
                  <button type="button" aria-expanded={open === i} aria-controls="c-app-panel" onClick={() => setOpen(i)}>
                    {it.title}
                  </button>
                  {open === i && (
                    <>
                      <p>{it.text}</p>
                      {/* On phones the chart opens right here, under the item that was tapped. */}
                      <div className="c-app c-app-inline">{it.panel}</div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="c-app c-app-side" id="c-app-panel" aria-live="polite">
            <div className="c-app-bar">
              <span>Sentinel · test period</span>
              <span className="c-app-chip c-num">{int(dataset.test_transfers)} transfers</span>
            </div>
            <h3 className="c-app-title">{ITEMS[open].title}</h3>
            <div className="c-app-body">{ITEMS[open].panel}</div>
          </div>
        </div>

        <div className="c-wrap">
          <div className="c-table-wrap">
            <table className="c-table">
              <caption>Every method on the test period</caption>
              <thead>
                <tr>
                  <th scope="col">Method</th>
                  <th scope="col">Alerts</th>
                  <th scope="col">Caught</th>
                  <th scope="col">Missed</th>
                  <th scope="col">Precision</th>
                  <th scope="col">Recall</th>
                  <th scope="col">F1</th>
                  <th scope="col">Alerts per real case</th>
                </tr>
              </thead>
              <tbody>
                {METHODS.map(({ name, row, tone }) => (
                  <tr key={name} className={tone === "model" ? "is-model" : undefined}>
                    <th scope="row"><span className={`c-dot c-bg-${tone}`} aria-hidden="true" />{name}</th>
                    <td>{int(row.alerts)}</td>
                    <td>{int(row.caught)}</td>
                    <td>{int(row.missed)}</td>
                    <td>{pct(row.precision)}</td>
                    <td>{pct(row.recall)}</td>
                    <td>{num(row.f1, 3)}</td>
                    <td>{num(row.alerts_per_true_case, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="c-light c-context" aria-labelledby="context-title">
        <div className={`c-wrap ${prCurve ? "c-split c-split-media" : ""}`}>
          {prCurve && (
            <figure className="c-media">
              <img src={prCurve} alt="Precision-recall curve of the model on the test period, with the rule baselines as points." />
              <figcaption>
                Precision against recall on the test period, straight from the Kaggle run. Blue: the model at every
                threshold. Red points: hand-written rules. Orange square: tuned rules.
              </figcaption>
            </figure>
          )}
          <div className="c-split-text">
            <h2 id="context-title" className="c-h2-sm">
              Comparable to published results. Not better.
            </h2>
            <ul className="c-facts">
              <li>
                <strong>IBM Graph Feature Preprocessor + XGBoost</strong>
                <span>Published F1 of <span className="c-num">{num(published.gfp_xgboost_ibm, 4)}</span> on the same dataset, averaged over several runs.</span>
              </li>
              <li>
                <strong>Best published graph neural network (Multi-PNA)</strong>
                <span>F1 of <span className="c-num">{num(published.multi_pna_ceiling, 4)}</span>.</span>
              </li>
              <li>
                <strong className="c-model-ink">Sentinel</strong>
                <span>F1 of <span className="c-num">{num(model.f1, 3)}</span> from a single tuned run.</span>
              </li>
              <li>
                <strong>Under default settings</strong>
                <span>
                  The verification checks use default parameters so their results compare with each other: F1 of{" "}
                  <span className="c-num">{num(verification.seeds.f1_mean, 3)} ± {num(verification.seeds.f1_std, 3)}</span> across{" "}
                  {verification.seeds.n} random seeds.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </>
  );
}
