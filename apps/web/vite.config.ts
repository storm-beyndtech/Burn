import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** The parts of Node this file uses; the repo has no Node types. */
interface Platform {
  process: {
    getBuiltinModule(id: "node:fs"): { readFileSync(path: URL, encoding: "utf8"): string };
  };
}
const { readFileSync } = (globalThis as unknown as Platform).process.getBuiltinModule("node:fs");

/**
 * `/local-case/NAME.json` is `cases/NAME.json` at the repo's root, which git ignores (ADR-046). The
 * dev server alone hands it out: no build has it, nor the case.
 */
const localCases = (): Plugin => ({
  name: "burn-local-cases",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/local-case", (request, response) => {
      const { url = "" } = request as { url?: string };
      const file = /^\/([a-z0-9][a-z0-9-]*\.json)$/.exec(url)?.[1];
      try {
        if (!file) throw new Error("not a case name");
        const content = readFileSync(new URL(`../../cases/${file}`, import.meta.url), "utf8");
        response.setHeader("Content-Type", "application/json");
        response.end(content);
      } catch {
        response.statusCode = 404;
        response.end(`cases/${file ?? "NAME.json"} isn't on this machine`);
      }
    });
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), localCases()],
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
