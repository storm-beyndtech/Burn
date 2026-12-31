import { defineConfig } from "vitest/config";
import { BASE } from "./build/links.ts";

/** The script and the styles only. `scripts/build.ts` writes the pages round them. */
export default defineConfig({
  base: `${BASE}/`,
  publicDir: false,
  build: {
    outDir: `dist${BASE}`,
    emptyOutDir: true,
    manifest: "assets.json",
    rolldownOptions: { input: "src/main.ts" },
  },
  preview: { port: 4320, strictPort: true, host: "127.0.0.1" },
  test: { include: ["test/**/*.test.ts"] },
});
