/**
 * Interactive demo on SIMULATED accounts (port of demo/index.html).
 * Pattern search here is simple rule matching, not the LightGBM model.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { REPORTING_LIMIT_USD, usd } from "../data/domain";
import { detect, type Hit } from "../graph/detect";
import { buildNetwork, plantCycle, settle, type Network } from "../graph/network";
import { NetworkView } from "../graph/view";

type Status = "Open" | "Investigating" | "SAR filed" | "Dismissed";
interface Case extends Hit {
  id: string;
  status: Status;
}

const STEPS = [
  { title: "Watch the network", text: "Each dot is a bank account; each line, a transfer between two accounts." },
  { title: "Run a scan", text: "The whole network is searched for known laundering shapes." },
  { title: "Read the case", text: "Open a case: everything else fades and the money's path is numbered in order." },
  { title: "Decide", text: "A person investigates, files a suspicious-activity report (SAR), or dismisses it." },
];

const fresh = () => {
  const net = buildNetwork({ seed: 20261212, accounts: 64, legit: 120, cycles: [4, 5], fanIns: 1 });
  settle(net);
  return net;
};

function Story({ c, net }: { c: Case; net: Network }) {
  const code = (id: number) => net.accounts[id].code;
  const es = [...c.transfers].sort((a, b) => a.time - b.time);
  const t0 = es[0].time;
  const last = es[es.length - 1];
  return (
    <>
      <p className="d-story">
        {c.kind === "cycle" ? (
          <>
            Money left <b className="d-red">{code(es[0].s)}</b>, passed through {es.length - 1} other accounts and came
            back to it {Math.round(last.time - t0)} hours later, {Math.round((1 - last.amt / es[0].amt) * 100)}% lighter.
            Real businesses rarely send money in a circle back to themselves.
          </>
        ) : (
          <>
            {c.senders} different accounts sent amounts just under the {usd(REPORTING_LIMIT_USD)} reporting limit to{" "}
            <b className="d-red">{code(c.hub!)}</b>, which then forwarded{" "}
            {usd(es.filter((e) => e.s === c.hub).reduce((a, e) => a + e.amt, 0))} onward. Splitting money to stay under
            that limit is called structuring.
          </>
        )}
      </p>
      <ol className="d-flow">
        {es.map((e, i) => (
          <li key={i}>
            <span className="d-flow-n">{i + 1}</span>
            <span className="d-flow-t">+{Math.round(e.time - t0)}h</span>
            <span>{code(e.s)} → {code(e.t)}</span>
            <b>{usd(e.amt)}</b>
          </li>
        ))}
      </ol>
      <p className="d-note">
        Found by simple pattern rules on simulated accounts. The real model scores every transfer with many learned
        features instead (see How it works).
      </p>
    </>
  );
}

export function Demo() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<NetworkView | null>(null);
  const [firstNet] = useState(fresh); // built once, not on every render
  const netRef = useRef<Network>(firstNet);
  const known = useRef(new Set<string>());
  const caseNo = useRef(0);
  const clock = useRef(168);
  const scanningRef = useRef(false);
  const timers = useRef<number[]>([]);

  const [cases, setCases] = useState<Case[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState("");
  const [, setTick] = useState(0); // re-render after the network changes

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => {
    const view = new NetworkView(canvasRef.current!, netRef.current, {
      showKinds: true,
      labels: true,
      padding: 36,
      onPick: (id) => {
        setSelected(id);
        setFocusId(null);
      },
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Keep the drawing in step with the cases.
  useEffect(() => {
    viewRef.current?.setAlerts(cases.filter((c) => c.status !== "Dismissed").flatMap((c) => c.transfers));
  }, [cases]);
  const focus = cases.find((c) => c.id === focusId) ?? null;
  useEffect(() => {
    viewRef.current?.setFocus(focus ? { transfers: focus.transfers, accounts: focus.accounts } : null);
  }, [focus]);
  useEffect(() => {
    viewRef.current?.setSelected(selected);
  }, [selected]);

  const scan = useCallback(() => {
    if (scanningRef.current) return;
    scanningRef.current = true;
    setScanning(true);
    setStep(1);
    setStatus("Scanning the network…");
    viewRef.current?.sweep();
    later(() => {
      const hits = detect(netRef.current).filter((h) => !known.current.has(h.sig));
      hits.forEach((h) => known.current.add(h.sig));
      const added: Case[] = hits.map((h) => ({
        ...h,
        id: `CASE-${String(++caseNo.current).padStart(4, "0")}`,
        status: "Open",
      }));
      scanningRef.current = false;
      setScanning(false);
      if (!added.length) {
        setStatus("Scan finished: no new suspicious patterns.");
        return;
      }
      setCases((c) => [...added.reverse(), ...c]);
      setFocusId(added[0].id);
      setSelected(null);
      setStep(2);
      setStatus(`Scan finished: ${added.length} suspicious pattern${added.length > 1 ? "s" : ""} found.`);
    }, viewRef.current?.reduced ? 150 : 1400);
  }, []);

  const inject = () => {
    const net = netRef.current;
    plantCycle(net, 3 + Math.floor(net.rand() * 3), clock.current);
    clock.current += 60;
    viewRef.current?.refresh();
    setTick((t) => t + 1);
    setStatus("New transfers arrived. Scanning…");
    later(scan, 700);
  };

  const reset = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    netRef.current = fresh();
    known.current = new Set();
    caseNo.current = 0;
    clock.current = 168;
    scanningRef.current = false;
    viewRef.current?.setNetwork(netRef.current);
    setCases([]);
    setFocusId(null);
    setSelected(null);
    setScanning(false);
    setStep(0);
    setStatus("Network reset.");
  };

  const decide = (id: string, s: Status) => {
    setCases((cs) => cs.map((c) => (c.id === id ? { ...c, status: s } : c)));
    setStep(3);
  };

  const net = netRef.current;
  const open = cases.filter((c) => c.status === "Open" || c.status === "Investigating").length;
  const acct = selected !== null ? net.accounts[selected] : null;

  return (
    <section className="c-dark d-demo" id="demo" aria-labelledby="demo-title">
      <div className="c-wrap">
        <h2 id="demo-title">
          See how a case is built.
        </h2>
        <p className="c-lede">
          A small network of simulated accounts with laundering hidden inside. Scan it, open what the scan finds and
          decide what to do, the way an investigator would.
        </p>

        <ol className="d-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className={i === step ? "is-on" : undefined} aria-current={i === step ? "step" : undefined}>
              <strong>{s.title}</strong>
              <span>{s.text}</span>
            </li>
          ))}
        </ol>

        <div className="d-app">
          <div className="d-toolbar">
            <span className="d-sim">Simulated accounts · illustration, not the model</span>
            <div className="d-actions">
              <button type="button" className="c-pill c-pill-accent c-pill-sm" onClick={scan} disabled={scanning}>
                {scanning ? "Scanning…" : "Run network scan"}
              </button>
              <button type="button" className="c-pill c-pill-ghost c-pill-sm d-red-btn" onClick={inject} disabled={scanning}>
                Inject a laundering ring
              </button>
              <button type="button" className="c-pill c-pill-ghost c-pill-sm" onClick={reset}>
                Reset
              </button>
            </div>
          </div>

          <div className="d-body">
            <div className="d-stage">
              <canvas
                ref={canvasRef}
                className="c-net-canvas"
                role="img"
                aria-label="Simulated network of bank accounts. Use the case list to explore what the scan finds."
              />
              <div className="d-legend" aria-hidden="true">
                <span><i className="d-k d-k-person" /> Person</span>
                <span><i className="d-k d-k-company" /> Company</span>
                <span><i className="d-k d-k-fintech" /> Fintech / exchange</span>
                <span><i className="d-k d-k-flag" /> Flagged</span>
              </div>
              <p className="d-status" role="status" aria-live="polite">{status}</p>
            </div>

            <aside className="d-side">
              <div className="d-panel">
                <h3>
                  Cases <small>{open} open · {cases.length} total</small>
                </h3>
                {cases.length === 0 ? (
                  <p className="d-empty">No cases yet. Run a network scan.</p>
                ) : (
                  <ul className="d-cases">
                    {cases.map((c) => (
                      <li key={c.id} className={`d-case ${c.id === focusId ? "is-sel" : ""} ${c.status === "Dismissed" || c.status === "SAR filed" ? "is-done" : ""}`}>
                        <button
                          type="button"
                          className="d-case-open"
                          aria-pressed={c.id === focusId}
                          onClick={() => {
                            setFocusId(c.id === focusId ? null : c.id);
                            setSelected(null);
                            setStep(2);
                          }}
                        >
                          <span className="d-case-top">
                            <span>{c.id}</span>
                            <span className={`d-badge d-badge-${c.status.replace(" ", "-").toLowerCase()}`}>{c.status}</span>
                          </span>
                          <span className="d-case-title">
                            {c.kind === "cycle" ? `Circular flow · ${c.transfers.length} hops` : `Fan-in to one account · ${c.senders} senders`}
                          </span>
                          <span className="d-case-meta">{c.accounts.size} accounts · {usd(c.total)} moved</span>
                        </button>
                        <span className="d-case-acts">
                          <button type="button" onClick={() => decide(c.id, "Investigating")}>Investigate</button>
                          <button type="button" onClick={() => decide(c.id, "SAR filed")}>File SAR</button>
                          <button type="button" onClick={() => decide(c.id, "Dismissed")}>Dismiss</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="d-panel">
                {focus ? (
                  <>
                    <h3>Why it was flagged <small>{focus.id}</small></h3>
                    <Story c={focus} net={net} />
                  </>
                ) : acct ? (
                  <>
                    <h3>Account <small>{acct.code}</small></h3>
                    <dl className="d-acct">
                      <dt>Holder type</dt><dd>{acct.kind}</dd>
                      <dt>Institution</dt><dd>{acct.bank}</dd>
                      {(() => {
                        const ins = net.transfers.filter((e) => e.t === acct.id);
                        const outs = net.transfers.filter((e) => e.s === acct.id);
                        const linked = cases.filter((c) => c.accounts.has(acct.id)).map((c) => c.id);
                        return (
                          <>
                            <dt>Money in</dt><dd>{usd(ins.reduce((a, e) => a + e.amt, 0))} · {ins.length} transfers</dd>
                            <dt>Money out</dt><dd>{usd(outs.reduce((a, e) => a + e.amt, 0))} · {outs.length} transfers</dd>
                            <dt>Cases</dt><dd className={linked.length ? "d-red" : undefined}>{linked.length ? linked.join(", ") : "none"}</dd>
                          </>
                        );
                      })()}
                    </dl>
                  </>
                ) : (
                  <>
                    <h3>Why it was flagged</h3>
                    <p className="d-empty">Open a case to see the money's path, step by step. You can also tap any account.</p>
                  </>
                )}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
