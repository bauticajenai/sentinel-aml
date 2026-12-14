/**
 * SIMULATED account network (ported from demo/index.html). Generated in the
 * browser for illustration only: these are not IBM data and not model output.
 */
export type Kind = "Person" | "Company" | "Fintech";
export type Pattern = "cycle" | "fan" | null;

export interface Account {
  id: number;
  code: string;
  kind: Kind;
  bank: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Transfer {
  s: number;
  t: number;
  amt: number;
  /** hours since the start of the simulation */
  time: number;
  /** offset so particles on different edges are not in lockstep */
  phase: number;
  /** which planted pattern this transfer belongs to (null = ordinary activity) */
  pattern: Pattern;
}

export interface Network {
  accounts: Account[];
  transfers: Transfer[];
  rand: () => number;
}

const KINDS: Kind[] = ["Person", "Person", "Person", "Person", "Company", "Company", "Fintech"];
const BANKS = ["Banco Norte", "Plata Bank", "NeoBank", "Andes Trust", "Coin Exchange", "Delta Credit"];

/** Small seeded generator (mulberry32): the same seed always draws the same network. */
export function seeded(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BuildOptions {
  seed: number;
  accounts: number;
  legit: number;
  /** length of each planted cycle, e.g. [4, 5] */
  cycles: number[];
  fanIns: number;
}

export function buildNetwork(o: BuildOptions): Network {
  const rand = seeded(o.seed);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
  const accounts: Account[] = Array.from({ length: o.accounts }, (_, id) => {
    const a = rand() * Math.PI * 2;
    const r = 60 + rand() * 260;
    return {
      id,
      code: `AC-${1000 + Math.floor(rand() * 9000)}`,
      kind: pick(KINDS),
      bank: pick(BANKS),
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      vx: 0,
      vy: 0,
    };
  });
  const net: Network = { accounts, transfers: [], rand };
  for (let i = 0; i < o.legit; i++) addLegit(net, rand() * 168);
  o.cycles.forEach((len) => plantCycle(net, len, rand() * 90));
  for (let i = 0; i < o.fanIns; i++) plantFanIn(net, rand() * 90);
  return net;
}

export function addLegit(net: Network, time: number): Transfer {
  const { rand, accounts } = net;
  const s = Math.floor(rand() * accounts.length);
  let t = Math.floor(rand() * accounts.length);
  if (s === t) t = (t + 1) % accounts.length;
  const tr: Transfer = { s, t, amt: Math.round(Math.exp(4 + rand() * 4.6)), time, phase: rand(), pattern: null };
  net.transfers.push(tr);
  return tr;
}

function distinct(net: Network, n: number): number[] {
  const set = new Set<number>();
  while (set.size < n) set.add(Math.floor(net.rand() * net.accounts.length));
  return [...set];
}

/** Money leaves an account, hops through others and comes back, a little lighter each hop. */
export function plantCycle(net: Network, len: number, start: number, ids = distinct(net, len)): Transfer[] {
  const { rand } = net;
  let amt = 40000 + rand() * 50000;
  let time = start;
  const out = ids.map((id, i) => {
    time += 2 + rand() * 8;
    const tr: Transfer = { s: id, t: ids[(i + 1) % len], amt: Math.round(amt), time, phase: rand(), pattern: "cycle" };
    amt *= 0.96 + rand() * 0.03;
    return tr;
  });
  net.transfers.push(...out);
  return out;
}

/** Many senders push amounts just under the USD 10,000 reporting limit into one mule, which forwards it. */
export function plantFanIn(net: Network, start: number, ids = distinct(net, 9)): Transfer[] {
  const { rand } = net;
  const [mule, exit] = ids;
  let sum = 0;
  const out: Transfer[] = ids.slice(2).map((s) => {
    const amt = 8500 + Math.round(rand() * 1450);
    sum += amt;
    return { s, t: mule, amt, time: start + rand() * 30, phase: rand(), pattern: "fan" as const };
  });
  out.push({ s: mule, t: exit, amt: Math.round(sum * 0.94), time: start + 36, phase: rand(), pattern: "fan" });
  net.transfers.push(...out);
  return out;
}

/**
 * One step of the force layout: accounts push each other apart, transfers pull
 * their two accounts together, and a weak pull keeps everything centred.
 */
export function layoutStep(net: Network, damping: number, pinned: Account | null = null) {
  const A = net.accounts;
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    for (let j = i + 1; j < A.length; j++) {
      const b = A[j];
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      const d2 = Math.max(dx * dx + dy * dy, 80);
      const f = 2200 / d2;
      const d = Math.sqrt(d2);
      dx /= d;
      dy /= d;
      a.vx += dx * f;
      a.vy += dy * f;
      b.vx -= dx * f;
      b.vy -= dy * f;
    }
  }
  for (const e of net.transfers) {
    const a = A[e.s];
    const b = A[e.t];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const k = (d - 95) * 0.00025;
    a.vx += dx * k;
    a.vy += dy * k;
    b.vx -= dx * k;
    b.vy -= dy * k;
  }
  for (const n of A) {
    if (n === pinned) {
      n.vx = n.vy = 0;
      continue;
    }
    n.vx = (n.vx - n.x * 0.002) * damping;
    n.vy = (n.vy - n.y * 0.002) * damping;
    n.x += Math.max(-6, Math.min(6, n.vx));
    n.y += Math.max(-6, Math.min(6, n.vy));
  }
}

/** Run the layout to rest before anything is shown, so the graph appears already calm. */
export function settle(net: Network, steps = 500) {
  for (let i = 0; i < steps; i++) layoutStep(net, i < 400 ? 0.82 : 0.5);
}
