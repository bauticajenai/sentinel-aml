import { useEffect, useRef } from "react";
import { heroNetwork } from "../graph/hero";
import { NetworkView } from "../graph/view";

export function HeroNetwork() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const net = heroNetwork();
    const view = new NetworkView(ref.current!, net, { padding: 40 });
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
