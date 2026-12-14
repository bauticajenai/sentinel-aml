import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The site imports ../results/metrics.json (the single source of truth for every
  // number), which lives outside site/. Allow the dev server to read it.
  server: { fs: { allow: [".."] } },
});
