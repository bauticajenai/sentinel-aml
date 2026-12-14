import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/500.css";
import "./styles/site.css";
import { Mark } from "./components/Mark";
import { LINKS } from "./data/links";
import { Ablation } from "./sections/Ablation";
import { Demo } from "./sections/Demo";
import { Footer } from "./sections/Footer";
import { Hero } from "./sections/Hero";
import { HowItWorks } from "./sections/HowItWorks";
import { Journey } from "./sections/Journey";
import { Limitations } from "./sections/Limitations";
import { Problem } from "./sections/Problem";
import { Results } from "./sections/Results";
import { Verification } from "./sections/Verification";

const NAV = [
  { href: "#problem", label: "Problem" },
  { href: "#demo", label: "Demo" },
  { href: "#results", label: "Results" },
  { href: "#verification", label: "Verification" },
  { href: "#how", label: "How it works" },
];

export default function App() {
  return (
    <div className="clean">
      <a className="c-skip" href="#results">Skip to results</a>
      <header className="c-nav">
        <div className="c-nav-inner">
          <a className="c-brand" href="#top">
            <Mark /> SENTINEL
          </a>
          <nav aria-label="Sections" className="c-nav-links">
            {NAV.map((n) => (
              <a key={n.href} href={n.href}>{n.label}</a>
            ))}
          </nav>
          <div className="c-nav-right">
            <a className="c-nav-text" href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a className="c-pill c-pill-accent c-pill-sm" href={LINKS.github} target="_blank" rel="noopener noreferrer">GitHub</a>
          </div>
        </div>
      </header>
      <main>
        <Hero />
        <Problem />
        <Demo />
        <Results />
        <Journey />
        <Ablation />
        <Verification />
        <HowItWorks />
        <Limitations />
      </main>
      <Footer />
    </div>
  );
}
