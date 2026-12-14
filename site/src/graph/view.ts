/**
 * Draws a SIMULATED Network on a <canvas>. Calm by design:
 * - the layout is settled before the first frame, so nothing jiggles in;
 * - continuous motion only where it means something: money flowing along
 *   laundering transfers, and one sweep while a scan runs;
 * - drawing stops when the canvas is off-screen or the tab is hidden;
 * - with prefers-reduced-motion, still frames only.
 */
import type { Account, Network, Transfer } from "./network";

export interface Palette {
  edge: string;
  node: string;
  alert: string;
  alertEdge: string;
  alertRing: string;
  particle: string;
  label: string;
  labelAlert: string;
  badgeBg: string;
  sweep: string;
  /** glow around laundering accounts and edges (0 = none) */
  glow: number;
  kind: Record<"Person" | "Company" | "Fintech", string>;
}

export const PALETTE: Palette = {
  edge: "rgba(203,213,225,.16)",
  node: "rgba(226,232,240,.85)",
  alert: "#ff5c63",
  alertEdge: "rgba(255,92,99,.8)",
  alertRing: "rgba(255,92,99,.35)",
  particle: "#ffa3a7",
  label: "#e2e8f0",
  labelAlert: "#ffc2c4",
  badgeBg: "#263449",
  sweep: "rgba(96,165,250,.5)",
  glow: 0.5,
  kind: { Person: "#cbd5e1", Company: "#60a5fa", Fintech: "#ffffff" },
};

/** PALETTE, with the colours the stylesheet defines (--net-* variables) taking priority. */
function themePalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    ...PALETTE,
    edge: v("--net-edge", PALETTE.edge),
    node: v("--net-node", PALETTE.node),
    label: v("--net-label", PALETTE.label),
    badgeBg: v("--net-badge-bg", PALETTE.badgeBg),
    sweep: v("--net-sweep", PALETTE.sweep),
    kind: {
      Person: v("--net-person", PALETTE.kind.Person),
      Company: v("--net-company", PALETTE.kind.Company),
      Fintech: v("--net-fintech", PALETTE.kind.Fintech),
    },
  };
}

export interface ViewOptions {
  /** colour and shape accounts by holder type; otherwise all the same dot */
  showKinds?: boolean;
  /** draw account codes next to flagged, focused and selected accounts */
  labels?: boolean;
  /** extra room around the graph, in screen pixels */
  padding?: number;
  /** "contain" keeps the layout's proportions; "stretch" spreads it to fill the whole canvas (a background). */
  fit?: "contain" | "stretch";
  palette?: Palette;
  /** makes accounts clickable; called with the account id, or null for empty space */
  onPick?: (id: number | null) => void;
}

export interface Focus {
  transfers: Transfer[];
  accounts: Set<number>;
}

const SWEEP_MS = 1400;

export class NetworkView {
  readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private alerts = new Set<Transfer>();
  private flagged = new Set<number>();
  private focus: Focus | null = null;
  private selected: number | null = null;
  private sweepStart = -1;

  private ctx: CanvasRenderingContext2D;
  private pal: Palette;
  private W = 0;
  private H = 0;
  private sx = 1;
  private sy = 1;
  private ox = 0;
  private oy = 0;
  private raf = 0;
  private onScreen = false;
  private resizeObs: ResizeObserver;
  private visObs: IntersectionObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    private net: Network,
    private opts: ViewOptions = {},
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.pal = opts.palette ?? themePalette();
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(canvas);
    this.visObs = new IntersectionObserver(([entry]) => {
      this.onScreen = entry.isIntersecting;
      if (this.onScreen) this.request();
    });
    this.visObs.observe(canvas);
    document.addEventListener("visibilitychange", this.onVisibility);
    if (opts.onPick) {
      canvas.addEventListener("pointerdown", this.onPointerDown);
      canvas.addEventListener("pointermove", this.onPointerMove);
    }
  }

  setNetwork(net: Network) {
    this.net = net;
    this.alerts.clear();
    this.flagged.clear();
    this.focus = null;
    this.selected = null;
    this.fit();
    this.request();
  }

  /** Transfers drawn as laundering (red, with money flowing); their accounts are flagged. */
  setAlerts(transfers: Iterable<Transfer>) {
    this.alerts = new Set(transfers);
    this.flagged = new Set();
    for (const t of this.alerts) {
      this.flagged.add(t.s);
      this.flagged.add(t.t);
    }
    this.request();
  }

  /** Fade everything except one case, and number its transfers in time order. */
  setFocus(focus: Focus | null) {
    this.focus = focus;
    this.request();
  }

  setSelected(id: number | null) {
    this.selected = id;
    this.request();
  }

  /** One sweep across the network while a scan runs. */
  sweep() {
    if (this.reduced) return;
    this.sweepStart = performance.now();
    this.request();
  }

  /** Redraw after the network changed (e.g. transfers were added). */
  refresh() {
    this.request();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.visObs.disconnect();
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    this.canvas.removeEventListener("pointermove", this.onPointerMove);
  }

  // ---------- internals ----------

  private onVisibility = () => {
    if (!document.hidden) this.request();
  };

  private hit(ev: PointerEvent): number | null {
    const r = this.canvas.getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    let best: number | null = null;
    let bestD = 18 * 18; // generous radius, good for fingers
    for (const n of this.net.accounts) {
      const [sx, sy] = this.toScreen(n);
      const d = (sx - x) ** 2 + (sy - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = n.id;
      }
    }
    return best;
  }

  private onPointerDown = (ev: PointerEvent) => this.opts.onPick?.(this.hit(ev));
  private onPointerMove = (ev: PointerEvent) => {
    this.canvas.style.cursor = this.hit(ev) !== null ? "pointer" : "default";
  };

  private get sweeping() {
    return this.sweepStart >= 0 && performance.now() - this.sweepStart < SWEEP_MS;
  }

  private get animating() {
    return !this.reduced && (this.alerts.size > 0 || this.sweeping);
  }

  private request() {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    this.raf = 0;
    this.draw(now);
    if (this.animating && this.onScreen && !document.hidden) this.request();
  };

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.W = r.width;
    this.H = r.height;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fit();
    this.request();
  }

  /** Scale and centre so the whole network fits the canvas. */
  private fit() {
    const A = this.net.accounts;
    const pad = this.opts.padding ?? 40;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const n of A) {
      x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x);
      y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y);
    }
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    const fx = Math.max(0.05, (this.W - pad * 2) / w);
    const fy = Math.max(0.05, (this.H - pad * 2) / h);
    if (this.opts.fit === "stretch") {
      this.sx = fx;
      this.sy = fy;
    } else {
      this.sx = this.sy = Math.min(fx, fy);
    }
    this.ox = (x0 + x1) / 2;
    this.oy = (y0 + y1) / 2;
  }

  private toScreen(n: Account): [number, number] {
    return [(n.x - this.ox) * this.sx + this.W / 2, (n.y - this.oy) * this.sy + this.H / 2];
  }

  private draw(now: number) {
    const { ctx, net, pal, focus } = this;
    if (!this.W || !this.H) return;
    ctx.clearRect(0, 0, this.W, this.H);
    const inFocusT = (e: Transfer) => !focus || focus.transfers.includes(e);
    const inFocusA = (id: number) => !focus || focus.accounts.has(id);

    // Ordinary transfers.
    ctx.lineWidth = 1;
    ctx.strokeStyle = pal.edge;
    ctx.globalAlpha = focus ? 0.35 : 1;
    ctx.beginPath();
    for (const e of net.transfers) {
      if (this.alerts.has(e)) continue;
      const [ax, ay] = this.toScreen(net.accounts[e.s]);
      const [bx, by] = this.toScreen(net.accounts[e.t]);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // A focused case that is no longer an alert (e.g. dismissed) still shows its path.
    if (focus) {
      ctx.strokeStyle = pal.label;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const e of focus.transfers) {
        if (this.alerts.has(e)) continue;
        const [ax, ay] = this.toScreen(net.accounts[e.s]);
        const [bx, by] = this.toScreen(net.accounts[e.t]);
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }

    // Laundering transfers.
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = pal.alertEdge;
    ctx.shadowColor = pal.alert;
    for (const e of this.alerts) {
      const on = inFocusT(e);
      ctx.globalAlpha = on ? 1 : 0.15;
      ctx.shadowBlur = on ? 8 * pal.glow : 0;
      const [ax, ay] = this.toScreen(net.accounts[e.s]);
      const [bx, by] = this.toScreen(net.accounts[e.t]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;

    // Money moving along laundering transfers, in the direction it was sent.
    if (!this.reduced) {
      ctx.fillStyle = pal.particle;
      for (const e of this.alerts) {
        if (!inFocusT(e)) continue;
        const [ax, ay] = this.toScreen(net.accounts[e.s]);
        const [bx, by] = this.toScreen(net.accounts[e.t]);
        const p = (now * 0.00045 + e.phase) % 1;
        ctx.beginPath();
        ctx.arc(ax + (bx - ax) * p, ay + (by - ay) * p, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Accounts.
    ctx.font = '500 11px "DM Sans", sans-serif';
    for (const n of net.accounts) {
      const [x, y] = this.toScreen(n);
      const bad = this.flagged.has(n.id);
      const kind = this.opts.showKinds ? n.kind : "Person";
      const r = kind === "Company" ? 5 : kind === "Fintech" ? 6 : 4.5;
      ctx.globalAlpha = inFocusA(n.id) ? 1 : 0.18;
      ctx.fillStyle = bad ? pal.alert : this.opts.showKinds ? pal.kind[kind] : pal.node;
      if (bad) {
        ctx.shadowColor = pal.alert;
        ctx.shadowBlur = 12 * pal.glow;
      }
      ctx.beginPath();
      if (kind === "Company") ctx.rect(x - r, y - r, r * 2, r * 2);
      else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (bad) {
        ctx.strokeStyle = pal.alertRing;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x, y, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (n.id === this.selected) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, r + 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      const showLabel =
        this.opts.labels && (n.id === this.selected || (focus ? focus.accounts.has(n.id) : bad));
      if (showLabel) {
        ctx.fillStyle = bad ? pal.labelAlert : pal.label;
        ctx.fillText(n.code, x + r + 7, y - r - 3);
      }
    }
    ctx.globalAlpha = 1;

    // Numbered money path for the focused case.
    if (focus) {
      const ordered = [...focus.transfers].sort((a, b) => a.time - b.time);
      ctx.font = '600 11px "DM Sans", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ordered.forEach((e, i) => {
        const [ax, ay] = this.toScreen(net.accounts[e.s]);
        const [bx, by] = this.toScreen(net.accounts[e.t]);
        const mx = ax + (bx - ax) * 0.55;
        const my = ay + (by - ay) * 0.55;
        ctx.fillStyle = pal.badgeBg;
        ctx.strokeStyle = pal.alert;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.labelAlert;
        ctx.fillText(String(i + 1), mx, my + 0.5);
      });
      ctx.textAlign = "start";
      ctx.textBaseline = "alphabetic";
    }

    // Scan sweep: one ring passing over the network.
    if (this.sweeping) {
      // The frame's timestamp can be slightly earlier than the moment sweep() ran.
      const t = Math.min(1, Math.max(0, (now - this.sweepStart) / SWEEP_MS));
      const R = Math.hypot(this.W, this.H) / 2;
      ctx.strokeStyle = pal.sweep;
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.W / 2, this.H / 2, R * t, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}
