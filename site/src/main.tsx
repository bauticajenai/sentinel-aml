import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Recording mode (?tour=1): loaded on demand, so the normal site never downloads it.
if (new URLSearchParams(window.location.search).get("tour") === "1") {
  import("./tour/tour").then((m) => m.runTour());
}
