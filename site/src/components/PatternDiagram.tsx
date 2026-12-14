/**
 * Small line-art diagrams of the four laundering shapes. A red dot (money)
 * travels along each path; with reduced motion the dots stay still.
 */
import { useEffect, useState } from "react";

export type PatternKind = "cycle" | "fan-in" | "scatter-gather" | "gather-scatter";

type Pt = [number, number];
const KEY = "#ff5c63";
const INK = "currentColor"; // follows --ink, set on the svg in site.css

function useReducedMotion() {
  const q = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Shorten a segment so it stops at the node's edge, leaving room for the arrow. */
function seg([x1, y1]: Pt, [x2, y2]: Pt, r = 9): string {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / d;
  const uy = (y2 - y1) / d;
  return `M${x1 + ux * r},${y1 + uy * r} L${x2 - ux * r},${y2 - uy * r}`;
}

interface Shape {
  nodes: { p: Pt; key?: boolean }[];
  edges: [number, number][];
  /** money routes: lists of node indices the dot follows */
  routes: number[][];
}

function shape(kind: PatternKind): Shape {
  if (kind === "cycle") {
    const c: Pt = [120, 80];
    const nodes = [0, 1, 2, 3].map((i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 2;
      return { p: [c[0] + Math.cos(a) * 52, c[1] + Math.sin(a) * 52] as Pt, key: i === 0 };
    });
    return { nodes, edges: [[0, 1], [1, 2], [2, 3], [3, 0]], routes: [[0, 1, 2, 3, 0]] };
  }
  if (kind === "fan-in") {
    const senders = [0, 1, 2, 3, 4].map((i) => ({ p: [36, 20 + i * 30] as Pt }));
    return {
      nodes: [...senders, { p: [138, 80], key: true }, { p: [212, 80] }],
      edges: [[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 6]],
      routes: [[0, 5, 6], [2, 5, 6], [4, 5, 6]],
    };
  }
  if (kind === "scatter-gather") {
    const mids = [0, 1, 2, 3].map((i) => ({ p: [120, 26 + i * 36] as Pt }));
    return {
      nodes: [{ p: [30, 80], key: true }, ...mids, { p: [210, 80], key: true }],
      edges: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 5], [3, 5], [4, 5]],
      routes: [[0, 1, 5], [0, 3, 5], [0, 4, 5]],
    };
  }
  const left = [0, 1, 2, 3].map((i) => ({ p: [30, 26 + i * 36] as Pt }));
  const right = [0, 1, 2, 3].map((i) => ({ p: [210, 26 + i * 36] as Pt }));
  return {
    nodes: [...left, { p: [120, 80], key: true }, ...right],
    edges: [[0, 4], [1, 4], [2, 4], [3, 4], [4, 5], [4, 6], [4, 7], [4, 8]],
    routes: [[0, 4, 6], [3, 4, 8], [1, 4, 5]],
  };
}

export function PatternDiagram({ kind, label }: { kind: PatternKind; label: string }) {
  const reduced = useReducedMotion();
  const { nodes, edges, routes } = shape(kind);
  const id = `arrow-${kind}`;
  return (
    <svg viewBox="0 0 240 160" className="p-diagram" role="img" aria-label={label}>
      <defs>
        <marker id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L8,4 L0,8 z" fill={INK} />
        </marker>
      </defs>
      {edges.map(([a, b], i) => (
        <path key={i} d={seg(nodes[a].p, nodes[b].p)} stroke={INK} strokeWidth="1.2" fill="none" markerEnd={`url(#${id})`} />
      ))}
      {nodes.map((n, i) => (
        <circle key={i} cx={n.p[0]} cy={n.p[1]} r="6" style={{ fill: n.key ? KEY : "var(--paper)" }} stroke={n.key ? KEY : INK} strokeWidth="1.2" />
      ))}
      {routes.map((r, i) => {
        const d = r.map((k, j) => `${j ? "L" : "M"}${nodes[k].p[0]},${nodes[k].p[1]}`).join(" ");
        const dur = kind === "cycle" ? 6 : 3.6;
        const start = nodes[r[0]].p;
        return reduced ? (
          i === 0 && <circle key={i} cx={(start[0] + nodes[r[1]].p[0]) / 2} cy={(start[1] + nodes[r[1]].p[1]) / 2} r="3.2" fill={KEY} />
        ) : (
          <circle key={i} r="3.2" fill={KEY}>
            <animateMotion dur={`${dur}s`} begin={`-${(i * dur) / routes.length}s`} repeatCount="indefinite" path={d} />
          </circle>
        );
      })}
    </svg>
  );
}
