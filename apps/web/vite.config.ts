import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** The parts of Node this file uses; the repo has no Node types. */
interface Platform {
  process: {
    getBuiltinModule(id: "node:fs"): {
      existsSync(path: URL): boolean;
      readdirSync(path: URL): string[];
      readFileSync(path: URL, encoding: "utf8"): string;
    };
  };
}
const fs = (globalThis as unknown as Platform).process.getBuiltinModule("node:fs");

/**
 * `/local-case/NAME.json` is `NAME.json` in the folder of cases, which git ignores (ADR-046). The
 * dev server alone hands it out: no build has it, nor the case. A name it hasn't got is answered
 * with the names it has, for a link is easy to get a little wrong.
 */
export const localCases = (folder: URL): Plugin => ({
  name: "burn-local-cases",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/local-case", (request, response) => {
      const { url = "" } = request as { url?: string };
      const file = /^\/([a-z0-9][a-z0-9-]*\.json)$/.exec(url)?.[1];
      const held = fs.existsSync(folder)
        ? fs.readdirSync(folder).filter((name) => name.endsWith(".json"))
        : [];
      if (file && held.includes(file)) {
        response.setHeader("Content-Type", "application/json");
        response.end(fs.readFileSync(new URL(file, folder), "utf8"));
        return;
      }
      const names = held.map((name) => name.slice(0, -".json".length)).sort();
      response.statusCode = 404;
      response.setHeader("Content-Type", "text/plain; charset=utf-8");
      response.end(
        `cases/${file ?? "NAME.json"} isn't on this machine. ${
          names.length > 0 ? `It has: ${names.join(", ")}` : "The cases folder is empty"
        }`,
      );
    });
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), localCases(new URL("../../cases/", import.meta.url))],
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
