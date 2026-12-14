import { num } from "../data/format";
import { ruleName, transfers, tunedRules, verification } from "../data/metrics";

const { shuffled_labels: shuf, seeds, weekday, model_vs_fair_rules: fair } = verification;

/** "PASS: no leakage" -> ["PASS", "no leakage"] */
const verdict = (s: string) => {
  const [head, ...rest] = s.split(":");
  return [head.trim(), rest.join(":").trim()] as const;
};

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="v-icon" aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Verification() {
  const [shufHead, shufText] = verdict(shuf.verdict);
  return (
    <section className="c-dark v-verify" id="verification" aria-labelledby="verification-title">
      <div className="c-wrap">
        <h2 id="verification-title">
          Checked for the usual ways
          {" "}<br />
          a model fools itself.
        </h2>
        <p className="c-lede">
          A good score can come from a mistake: information from the future leaking in, a weak baseline, or plain luck.
          Each was tested. These checks use default parameters, without tuning, so their numbers are compared with each other rather than with the tuned headline.
        </p>

        <ul className="v-grid">
          <li>
            <Icon d="M4 12h4l2-5 4 10 2-5h4" />
            <h3>Leakage test <span className="v-pass">{shufHead}</span></h3>
            <p>
              Trained on shuffled labels, a model has nothing real to learn, so it must score no better than chance. It
              scored a PR-AUC of <span className="c-num">{num(shuf.pr_auc, 4)}</span>, the same as the random base rate of{" "}
              <span className="c-num">{num(shuf.base_rate, 4)}</span>: {shufText}. Every feature is also computed only from
              transfers made before the one being scored, and an automated test checks it.
            </p>
          </li>
          <li>
            <Icon d="M5 19V9m7 10V5m7 14v-7" />
            <h3>A fair baseline</h3>
            <p>
              The rules got the same treatment as the model: thresholds and combination chosen on validation data (best:{" "}
              {tunedRules.combo.map(ruleName).join(" + ")}). Even with default parameters, the model catches{" "}
              <span className="c-num">{num(fair.caught_ratio, 1)}×</span> as much laundering and needs{" "}
              <span className="c-num">{num(fair.alerts_per_true_case_model, 1)}</span> alerts per real case, against{" "}
              <span className="c-num">{num(fair.alerts_per_true_case_rules, 1)}</span> for the rules. (The headline{" "}
              <span className="c-num">{num(transfers.model.alerts_per_true_case, 1)}</span> comes from the tuned model.)
            </p>
          </li>
          <li>
            <Icon d="M4 17c3-8 5-8 8 0s5 8 8 0" />
            <h3>Not a lucky run</h3>
            <p>
              Retrained with {seeds.n} different random seeds, F1 stays at{" "}
              <span className="c-num">{num(seeds.f1_mean, 3)} ± {num(seeds.f1_std, 3)}</span>. The tuned headline of{" "}
              <span className="c-num">{num(transfers.model.f1, 3)}</span> is a single run, which is why it is presented as
              comparable to published results rather than better.
            </p>
          </li>
          <li>
            <Icon d="M7 3v3m10-3v3M4 9h16M5 6h14v14H5z" />
            <h3>The weekday decision</h3>
            <p>
              The day of the week nudged F1 from <span className="c-num">{num(weekday.without, 3)}</span> to{" "}
              <span className="c-num">{num(weekday.with, 3)}</span>, but in synthetic data it is more likely a quirk of the
              simulator than real behaviour. Verdict: {weekday.verdict}.
            </p>
          </li>
        </ul>
      </div>
    </section>
  );
}
