import { limitations, nextSteps } from "../data/metrics";

export function Limitations() {
  return (
    <section className="c-dark l-limits" id="limitations" aria-labelledby="limitations-title">
      <div className="c-wrap">
        <h2 id="limitations-title">What this does not show, yet.</h2>
        <div className="l-cols">
          <div>
            <h3>Limitations</h3>
            <ul className="l-list">
              {limitations.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Next steps</h3>
            <ul className="l-list">
              {nextSteps.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
