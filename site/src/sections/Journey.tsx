import { num, pct } from "../data/format";
import { versions } from "../data/metrics";

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1) + ".";

export function Journey() {
  return (
    <section className="c-dark j-journey" id="journey" aria-labelledby="journey-title">
      <div className="c-wrap">
        <h2 id="journey-title">
          Three versions, each fixing
          {" "}<br />
          what the last one missed.
        </h2>
        <p className="c-lede">
          The same pipeline, improved twice. The first two versions are earlier runs of it; the third is the one whose
          results appear above.
        </p>
        <ol className="j-list">
          {versions.map((v) => (
            <li key={v.version} className={v.version === versions[versions.length - 1].version ? "is-last" : undefined}>
              <span className="j-version">{v.version}</span>
              <p className="j-change">{sentence(v.change)}</p>
              <dl className="j-nums">
                <div>
                  <dt>F1</dt>
                  <dd className="c-num">{num(v.f1, 3)}</dd>
                </div>
                <div>
                  <dt>PR-AUC</dt>
                  <dd className="c-num">{num(v.pr_auc, 3)}</dd>
                </div>
              </dl>
              <span className="j-track" aria-hidden="true">
                <span style={{ width: `${v.f1 * 100}%` }} />
              </span>
              <p className="j-fine">
                {pct(v.precision)} precision · {pct(v.recall)} recall · {num(v.alerts_per_true_case, 1)} alerts per real case
              </p>
            </li>
          ))}
        </ol>
        <p className="c-fine">The bar shows F1 on a scale from 0 to 1.</p>
      </div>
    </section>
  );
}
