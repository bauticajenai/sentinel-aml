/**
 * Simple pattern search for the SIMULATED demo (ported from demo/index.html).
 * This is rule-style matching, not the LightGBM model.
 */
import { DEMO_RULES as R, REPORTING_LIMIT_USD } from "../data/domain";
import type { Network, Transfer } from "./network";

export interface Hit {
  kind: "cycle" | "fan";
  transfers: Transfer[];
  accounts: Set<number>;
  total: number;
  /** fan-in only */
  hub?: number;
  senders?: number;
  /** stable identity, so a pattern is reported once */
  sig: string;
}

export function detect(net: Network): Hit[] {
  const T = net.transfers;
  const n = net.accounts.length;
  const out: number[][] = Array.from({ length: n }, () => []);
  const inc: number[][] = Array.from({ length: n }, () => []);
  T.forEach((e, i) => {
    out[e.s].push(i);
    inc[e.t].push(i);
  });
  const found: { kind: Hit["kind"]; edges: number[]; hub?: number; senders?: number }[] = [];

  // Cycles: each hop after the previous one, amounts close to the first hop,
  // and the loop closes back on the starting account within the window.
  const seen = new Set<string>();
  for (let start = 0; start < n; start++) {
    const path: number[] = [];
    const visited = new Set([start]);
    const dfs = (node: number) => {
      if (path.length >= R.maxCycleHops) return;
      for (const ei of out[node]) {
        const e = T[ei];
        const last = path.length ? T[path[path.length - 1]] : null;
        if (last && e.time <= last.time) continue;
        if (path.length) {
          const r = e.amt / T[path[0]].amt;
          if (r < 1 - R.cycleAmountTolerance || r > 1 + R.cycleAmountTolerance) continue;
        }
        if (e.t === start && path.length >= 2) {
          const p = [...path, ei];
          const key = [...p].sort((a, b) => a - b).join(",");
          if (e.time - T[p[0]].time <= R.cycleWindowH && !seen.has(key)) {
            seen.add(key);
            found.push({ kind: "cycle", edges: p });
          }
          continue;
        }
        if (!visited.has(e.t)) {
          visited.add(e.t);
          path.push(ei);
          dfs(e.t);
          path.pop();
          visited.delete(e.t);
        }
      }
    };
    dfs(start);
  }

  // Fan-in with structuring: many senders just under the reporting limit,
  // then the money is forwarded soon after.
  for (let a = 0; a < n; a++) {
    const ins = inc[a].filter((i) => T[i].amt >= R.structuringFloorUsd && T[i].amt < REPORTING_LIMIT_USD);
    const senders = new Set(ins.map((i) => T[i].s));
    if (senders.size < R.minFanInSenders) continue;
    const tMax = Math.max(...ins.map((i) => T[i].time));
    const outs = out[a].filter((i) => T[i].time >= tMax && T[i].time - tMax <= R.fanOutWindowH);
    found.push({ kind: "fan", edges: [...ins, ...outs], hub: a, senders: senders.size });
  }

  return found.map((f) => {
    const transfers = f.edges.map((i) => T[i]);
    const accounts = new Set<number>();
    transfers.forEach((e) => {
      accounts.add(e.s);
      accounts.add(e.t);
    });
    return {
      kind: f.kind,
      transfers,
      accounts,
      total: transfers.reduce((a, e) => a + e.amt, 0),
      hub: f.hub,
      senders: f.senders,
      sig: `${f.kind}:${[...accounts].sort((a, b) => a - b).join("-")}`,
    };
  });
}
