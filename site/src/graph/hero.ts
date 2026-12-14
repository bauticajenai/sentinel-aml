import { buildNetwork, plantCycle, plantFanIn, settle, type Network } from "./network";

const CYCLE = [0, 1, 2, 3, 4]; // accounts used by the cycle
const FAN = [5, 6, 7, 8, 9, 10, 11, 12, 13]; // mule, exit, then seven senders

/**
 * Hero picture (SIMULATED): a cycle on the left and a fan-in on the right, each
 * on its own accounts. Every pattern account keeps at most one ordinary
 * transfer, so the shapes sit inside the network without being tangled in it.
 * Returned already settled.
 */
export interface HeroOptions {
  accounts: number;
  legit: number;
  /** After the layout settles, move each pattern to this point of the network's bounding box
   * (fractions of width and height), e.g. to keep them clear of the text when the network is a background. */
  place?: { cycle: [number, number]; fan: [number, number] };
}

/** Shift a group of accounts so that its centre lands at (fx, fy) of the whole network's bounding box. */
function moveGroup(net: Network, ids: number[], fx: number, fy: number) {
  const A = net.accounts;
  const xs = A.map((a) => a.x);
  const ys = A.map((a) => a.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const cx = ids.reduce((t, i) => t + A[i].x, 0) / ids.length;
  const cy = ids.reduce((t, i) => t + A[i].y, 0) / ids.length;
  const dx = x0 + fx * (x1 - x0) - cx;
  const dy = y0 + fy * (y1 - y0) - cy;
  for (const i of ids) {
    A[i].x += dx;
    A[i].y += dy;
  }
}

export function heroNetwork(opts: HeroOptions = { accounts: 46, legit: 70 }): Network {
  const size = { accounts: opts.accounts, legit: opts.legit };
  const net = buildNetwork({ seed: 20261212, ...size, cycles: [], fanIns: 0 });
  const inPattern = new Set([...CYCLE, ...FAN]);
  const used = new Set<number>();
  net.transfers = net.transfers.filter((t) => {
    const ps = inPattern.has(t.s);
    const pt = inPattern.has(t.t);
    if (!ps && !pt) return true;
    if (ps && pt) return false;
    const p = ps ? t.s : t.t;
    if (used.has(p)) return false;
    used.add(p);
    return true;
  });
  plantCycle(net, CYCLE.length, 10, CYCLE);
  plantFanIn(net, 40, FAN);

  const place = (id: number, x: number, y: number) => Object.assign(net.accounts[id], { x, y });
  CYCLE.forEach((id, i) => {
    const a = (i / CYCLE.length) * Math.PI * 2;
    place(id, -200 + Math.cos(a) * 80, Math.sin(a) * 80);
  });
  const [mule, exit, ...senders] = FAN;
  place(mule, 180, 0);
  place(exit, 310, 20);
  senders.forEach((id, i) => {
    const a = Math.PI / 2 + (i / (senders.length - 1)) * Math.PI;
    place(id, 180 + Math.cos(a) * 110, Math.sin(a) * 110);
  });
  settle(net);
  if (opts.place) {
    moveGroup(net, CYCLE, ...opts.place.cycle);
    moveGroup(net, FAN, ...opts.place.fan);
  }
  return net;
}
