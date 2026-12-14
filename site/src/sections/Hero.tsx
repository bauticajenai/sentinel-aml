import { num } from "../data/format";
import { LINKS } from "../data/links";
import { transfers } from "../data/metrics";
import { HeroNetwork } from "../components/HeroNetwork";

export function Hero() {
  return (
    <section className="c-hero c-hero-bg" id="top">
      <div className="c-wrap c-hero-copy">
        <h1>
          Laundering hides in networks.
          {" "}<br />
          Sentinel looks there.
        </h1>
        <p className="c-hero-sub">
          The model needs <b className="c-num c-model">{num(transfers.model.alerts_per_true_case, 1)}</b> alerts to find
          each real laundering case. Compliance rules tuned on the same data need{" "}
          <b className="c-num c-rules">{num(transfers.tunedRules.alerts_per_true_case, 1)}</b>.
        </p>
        <div className="c-cta">
          <a className="c-pill c-pill-accent" href={LINKS.github} target="_blank" rel="noopener noreferrer">
            View the code on GitHub
          </a>
          <a className="c-pill c-pill-ghost" href="#results">
            See the results
          </a>
        </div>
      </div>
      <div className="c-hero-net">
        <HeroNetwork />
      </div>
      <p className="c-notice">
        <span className="c-dot-red" aria-hidden="true" /> The network shown here is simulated: an illustration of
        two laundering patterns, not the model running. All results come from IBM's synthetic AML benchmark.
      </p>
    </section>
  );
}
