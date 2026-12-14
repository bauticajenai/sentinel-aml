import { useEffect, useRef } from "react";
import { heroNetwork } from "../graph/hero";
import { NetworkView } from "../graph/view";

export function HeroNetwork() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // Behind the copy on wide screens: a denser network spread over the whole hero.
    const background = window.matchMedia("(min-width: 721px)").matches;
    const net = background ? heroNetwork({ accounts: 88, legit: 150, place: { cycle: [0.14, 0.7], fan: [0.84, 0.66] } }) : heroNetwork();
    const view = new NetworkView(ref.current!, net, background ? { padding: 56, fit: "stretch" } : { padding: 40 });
    view.setAlerts(net.transfers.filter((t) => t.pattern !== null));
    return () => view.destroy();
  }, []);

  return (
    <canvas
      ref={ref}
      className="c-net-canvas"
      role="img"
      aria-label="Simulated network of bank accounts. Most transfers are ordinary; the ones in red form a cycle that returns money to its origin and a fan-in of many senders into one account."
    />
  );
}
