import { spawnSync } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { boundaryIssues } from "./boundary-policy.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const entries = process.argv.slice(2);
const inputs = entries.length ? entries : ["packages", "apps"];
const expected = [];
const ignored = new Set([
  "node_modules",
  "dist",
  "coverage",
  "test-results",
  "playwright-report",
  "storybook-static",
  ".turbo",
]);

async function discover(path) {
  const absolute = resolve(root, path);
  const info = await stat(absolute);
  if (info.isDirectory()) {
    for (const entry of await readdir(absolute)) {
      if (!ignored.has(entry)) await discover(join(absolute, entry));
    }
  } else if (/\.[cm]?tsx?$/i.test(path)) {
    expected.push(relative(root, absolute).replaceAll("\\", "/"));
  }
}

try {
  for (const input of inputs) await discover(input);
  if (!expected.length) throw new Error("No TypeScript source inputs discovered.");
  const version = JSON.parse(
    await readFile(join(root, "node_modules/typescript/package.json"), "utf8"),
  ).version;
  const directory = join(root, "node_modules/dependency-cruiser");
  const pkg = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
  const cli = join(directory, typeof pkg.bin === "string" ? pkg.bin : pkg.bin.depcruise);
  const result = spawnSync(
    process.execPath,
    [
      cli,
      "--config",
      join(root, "packages/config/depcruise.cjs"),
      "--output-type",
      "json",
      ...inputs,
    ],
    { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
  );
  if (result.error || result.status === null || result.status > 1) {
    throw new Error(`dependency-cruiser failed: ${result.error ?? result.stderr}`);
  }
  const issues = boundaryIssues(JSON.parse(result.stdout), {
    expected,
    diagnostics: result.stderr,
    version,
    root,
  });
  if (issues.length) throw new Error(issues.join("\n"));
  process.stdout.write(
    `Boundary check: ${expected.length} TypeScript sources inspected; no skipped/unresolved TypeScript or rule violations.\n`,
  );
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
  process.exitCode = 1;
}
