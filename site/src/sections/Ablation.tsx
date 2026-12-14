import { num, pct } from "../data/format";
import { ablation } from "../data/metrics";

export function Ablation() {
  const { steps, behaviour: b, profile: p } = ablation;
  const max = Math.max(...steps.flatMap((s) => [s.f1, s.pr_auc]));
  return (
    <section className="c-light a-ablation" id="features" aria-labelledby="features-title">
      <div className="c-wrap">
        <h2 id="features-title">What each group of features adds.</h2>
        <p className="c-lede">
          Starting from the transfer alone, each row adds one group of features to the row before. These runs use
          default parameters, so the rows compare with each other but not with the tuned headline.
        </p>

        <div className="c-split a-split">
          <figure className="a-chart">
            <figcaption className="a-legend">
              <span><i className="a-key a-key-f1" /> F1</span>
              <span><i className="a-key a-key-pr" /> PR-AUC</span>
            </figcaption>
            <ol>
              {steps.map((s) => (
                <li key={s.step} className={s === p ? "is-note" : undefined}>
                  <span className="a-step">{s.step}</span>
                  <span className="a-bars">
                    <span className="a-row">
                      <span className="a-bar a-f1" style={{ width: `${(s.f1 / max) * 100}%` }} />
                      <span className="a-val c-num">{num(s.f1, 3)}</span>
                    </span>
                    <span className="a-row">
                      <span className="a-bar a-pr" style={{ width: `${(s.pr_auc / max) * 100}%` }} />
                      <span className="a-val c-num">{num(s.pr_auc, 3)}</span>
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </figure>

          <aside className="a-note">
            <h3>Why F1 dips at “own-profile deviation”</h3>
            <p>
              Adding how far each account strays from its usual behaviour lowers F1 from{" "}
              <span className="c-num">{num(b.f1, 3)}</span> to <span className="c-num">{num(p.f1, 3)}</span>, yet PR-AUC rises
              from <span className="c-num">{num(b.pr_auc, 3)}</span> to <span className="c-num">{num(p.pr_auc, 3)}</span>.
            </p>
            <p>
              The two measure different things. PR-AUC scores the whole ranking, at every possible threshold: with these
              features, laundering moved up the list. F1 is measured at the single threshold chosen on validation data, and
              at that threshold the model became more cautious: precision went from {pct(b.precision)} to {pct(p.precision)},
              while recall fell from {pct(b.recall)} to {pct(p.recall)}. The network and neighbour-risk features that follow
              bring recall back.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}
