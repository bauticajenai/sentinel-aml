import { Mark } from "../components/Mark";
import { LINKS } from "../data/links";
import { dataset } from "../data/metrics";

const BUILT_WITH = ["Python", "pandas", "LightGBM", "Optuna", "SHAP", "React", "TypeScript", "Vite"];

export function Footer() {
  return (
    <footer className="f-footer">
      <div className="c-wrap">
        <div className="f-top">
          <div className="f-brand">
            <a className="c-brand" href="#top">
              <Mark /> SENTINEL
            </a>
            <p>A money-laundering detector that reads the network of accounts, not single transfers.</p>
          </div>
          <nav className="f-cols" aria-label="Footer">
            <div>
              <h3>Project</h3>
              <a href={LINKS.github} target="_blank" rel="noopener noreferrer">Code on GitHub</a>
              <a href="#results">Results</a>
              <a href="#how">How it works</a>
              <a href="#limitations">Limitations</a>
            </div>
            <div>
              <h3>Data</h3>
              <a href={LINKS.dataset} target="_blank" rel="noopener noreferrer">{dataset.name}</a>
              <span>Synthetic · CDLA-Sharing-1.0</span>
            </div>
            <div>
              <h3>Author</h3>
              <span>Bautista Cajén</span>
              <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </div>
          </nav>
        </div>
        <p className="f-built">Built with {BUILT_WITH.join(" · ")}</p>
        <div className="f-disclaimers">
          <p>
            All results come from IBM's synthetic AML dataset, not from real bank data. The interactive network on this
            page is simulated in your browser and does not run the model.
          </p>
          <p>Sentinel is a student portfolio project, not a commercial product or a regulated service.</p>
        </div>
      </div>
    </footer>
  );
}
