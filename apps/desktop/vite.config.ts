import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  publicDir: "../web/public",
  // The case and layout workers import modules of their own, which only ES workers can split.
  worker: { format: "es" },
  server: { port: 5183, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
  test: { include: ["src/**/*.test.{ts,tsx}"] },
});
