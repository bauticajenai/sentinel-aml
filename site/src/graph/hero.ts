import { buildNetwork, plantCycle, plantFanIn, settle, type Network } from "./network";

const CYCLE = [0, 1, 2, 3, 4]; // accounts used by the cycle
const FAN = [5, 6, 7, 8, 9, 10, 11, 12, 13]; // mule, exit, then seven senders

/**
 * Hero picture (SIMULATED): a cycle on the left and a fan-in on the right, each
 * on its own accounts. Every pattern account keeps at most one ordinary
 * transfer, so the shapes sit inside the network without being tangled in it.
 * Returned already settled.
 */
export function heroNetwork(): Network {
  const net = buildNetwork({ seed: 20261212, accounts: 46, legit: 70, cycles: [], fanIns: 0 });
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
  return net;
}
