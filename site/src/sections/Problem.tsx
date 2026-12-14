import { PatternDiagram, type PatternKind } from "../components/PatternDiagram";
import { REPORTING_LIMIT_USD, usd } from "../data/domain";

const PATTERNS: { kind: PatternKind; title: string; text: string }[] = [
  {
    kind: "cycle",
    title: "Cycle",
    text: "Money leaves an account, passes through others and comes back to where it started, a little lighter at each hop.",
  },
  {
    kind: "fan-in",
    title: "Fan-in and structuring",
    text: `Many accounts send amounts just under the ${usd(REPORTING_LIMIT_USD)} reporting limit to one “mule”, which passes the total on.`,
  },
  {
    kind: "scatter-gather",
    title: "Scatter-gather",
    text: "One source splits the money across several intermediaries, and they all forward it to the same destination.",
  },
  {
    kind: "gather-scatter",
    title: "Gather-scatter",
    text: "One account collects from many new senders and quickly pays out to many new receivers.",
  },
];

export function Problem() {
  return (
    <section className="c-light p-problem" id="problem" aria-labelledby="problem-title">
      <div className="c-wrap">
        <h2 id="problem-title">
          Each transfer looks normal.
          {" "}<br />
          The shape they make does not.
        </h2>
        <p className="c-lede">
          Money laundering means making criminal money look legitimate. It is moved through chains of accounts (mules,
          shell companies, exchanges) so that no single transfer stands out. A rule that checks one transfer at a time
          misses it; looking at the network around each account does not. These are four of the shapes laundering
          leaves behind.
        </p>
        <ul className="p-grid">
          {PATTERNS.map((p) => (
            <li key={p.kind}>
              <div className="p-media">
                <PatternDiagram kind={p.kind} label={`Diagram of a ${p.title.toLowerCase()} pattern. ${p.text}`} />
              </div>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
