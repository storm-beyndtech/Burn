import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // The case and layout workers import modules of their own, which only ES workers can split.
  worker: { format: "es" },
  // `--mode perf` builds the perf harness's page (BW-06-14) into a folder of its own, so the app's
  // build never carries it.
  ...(mode === "perf" && {
    build: {
      outDir: "dist/perf",
      rolldownOptions: { input: { perf: "perf.html" } },
    },
  }),
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
  },
}));
