import type { ReactNode } from "react";
import { int, num } from "../data/format";
import { featureName, threshold, topFeatures } from "../data/metrics";

const GROUPS = ["The transfer itself", "Recent behaviour", "Own-profile deviation", "Network patterns", "Neighbour risk"];

const STEPS: { title: string; text: ReactNode; groups?: boolean }[] = [
  {
    title: "Transfers",
    text: "Each transfer: who sent it, who received it, the amount converted to US dollars, when, and how it was paid.",
  },
  {
    title: "Features",
    text: "Measurements about each transfer, computed only from what happened before it, in five groups:",
    groups: true,
  },
  {
    title: "First-stage model",
    text: "A first model scores every transfer. On the training data, each block of time is scored by a model that never saw it, so the scores are not memorised.",
  },
  {
    title: "Neighbour risk",
    text: "How suspicious the recent transfers around the sender and the receiver looked to the first model: guilt by association.",
  },
  {
    title: "Final model",
    text: "LightGBM (gradient-boosted decision trees) with every feature, tuned with Optuna.",
  },
  {
    title: "Threshold",
    text: <>A transfer becomes an alert when its score passes <span className="c-num">{num(threshold, 3)}</span>, a cut-off chosen on validation data, never on the test period.</>,
  },
  {
    title: "Reasons",
    text: "Every alert lists the features that pushed its score up the most (SHAP values), so an analyst can see why.",
  },
  {
    title: "A person decides",
    text: "The model ranks and explains. An investigator reviews the case and decides what to do.",
  },
];

export function HowItWorks() {
  const max = topFeatures[0][1];
  return (
    <section className="c-light h-how" id="how" aria-labelledby="how-title">
      <div className="c-wrap c-split">
        <div className="h-intro">
          <h2 id="how-title">How it works.</h2>
          <p className="c-lede">
            From raw transfers to an alert a person can act on. The full code is on GitHub; the results on this
            page come from one run of it on Kaggle.
          </p>
        </div>
        <ol className="h-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className={i === STEPS.length - 1 ? "is-human" : undefined}>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {s.groups && (
                <ul className="h-chips">
                  {GROUPS.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </div>

      <div className="c-wrap">
        <figure className="h-features">
          <figcaption>
            <h3>What the model leans on most</h3>
            <p>
              Importance of each feature in the final model (total gain). Payment format and amount carry much of the
              signal, which may partly reflect choices in IBM's simulator (see Limitations).
            </p>
          </figcaption>
          <ol>
            {topFeatures.map(([code, gain]) => (
              <li key={code}>
                <span className="h-fname">{featureName(code)}</span>
                <span className="h-ftrack">
                  <span style={{ width: `${(gain / max) * 100}%` }} />
                </span>
                <span className="h-fval c-num">{int(gain)}</span>
              </li>
            ))}
          </ol>
        </figure>
      </div>
    </section>
  );
}
