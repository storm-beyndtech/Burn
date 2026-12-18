// `pnpm conformance <folder>`: prints the conformance report for a case folder (BW-04-18). The
// folder is read where it is and nothing is written; see README.md.
import { stat } from "node:fs/promises";
import { register } from "node:module";
import { resolve } from "node:path";

register("./resolve-ts.mjs", import.meta.url);
const { conformanceReport } = await import("./report.mjs");

const folder = process.argv[2];
// pnpm runs scripts from the repo root; INIT_CWD is where the command was typed.
// biome-ignore lint/suspicious/noUndeclaredEnvVars: pnpm sets it, and this is no turbo task.
const root = folder && resolve(process.env.INIT_CWD ?? process.cwd(), folder);
if (!root || !(await stat(root).catch(() => undefined))?.isDirectory()) {
  process.stderr.write("Usage: pnpm conformance <case folder>\n");
  process.exitCode = 1;
} else {
  process.stdout.write(await conformanceReport(root));
}
