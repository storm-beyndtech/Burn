import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import stylelint from "stylelint";
import { boundaryIssues } from "./boundary-policy.mjs";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../../", import.meta.url));
const config = require("../../packages/config/depcruise.cjs");
const biomeConfig = JSON.parse(await readFile(join(root, "biome.json"), "utf8"));
const packageBin = async (name, binary) => {
  const directory = join(root, "node_modules", name);
  const pkg = JSON.parse(await readFile(join(directory, "package.json"), "utf8"));
  return join(directory, typeof pkg.bin === "string" ? pkg.bin : pkg.bin[binary]);
};
const cruiser = await packageBin("dependency-cruiser", "depcruise");
const biome = await packageBin("@biomejs/biome", "biome");
const generated = join(root, "tools/lint-fixtures/test-results");
await mkdir(generated, { recursive: true });
const runDirectory = await mkdtemp(join(generated, "run-"));
const cases = JSON.parse(await readFile(new URL("./cases.json", import.meta.url), "utf8"));
const libraries = [
  ["radix", "@radix-ui/react-dialog"],
  ["overlays", "@radix-ui/react-dialog"],
  ["drawers", "vaul"],
  ["lucide", "lucide-react"],
  ["material-icons", "material-icon-theme"],
  ["dockview", "dockview-react"],
  ["arborist", "react-arborist"],
  ["tanstack", "@tanstack/react-table"],
  ["cmdk", "cmdk"],
  ["sonner", "sonner"],
  ["codemirror", "@codemirror/view"],
  ["shiki", "shiki"],
  ["markdown", "unified"],
  ["sigma", "sigma"],
  ["graphology", "graphology"],
  ["charts", "@visx/axis"],
  ["zustand", "zustand"],
  ["zod", "zod"],
  ["fuzzysort", "fuzzysort"],
  ["tauri", "@tauri-apps/api"],
  ["terminal", "@xterm/xterm"],
];
for (const [name, library] of libraries) {
  cases.push({
    name: `fence-${name}`,
    rule: `fence-${name}`,
    entry: "packages/shell/src/probe.ts",
    library,
  });
}
cases.push({
  name: "l0-no-react",
  rule: "l0-no-react",
  entry: "packages/tokens/src/probe.ts",
  library: "react",
});

const covered = new Set();
for (const fixture of cases) {
  const directory = join(runDirectory, fixture.name);
  const imports = new Map();
  const entry = fixture.entry ?? fixture.edges[0][0];
  for (const [from, to] of fixture.edges ?? []) {
    if (!imports.has(from)) imports.set(from, []);
    if (!imports.has(to)) imports.set(to, []);
    const target = relative(dirname(from), to).replaceAll("\\", "/");
    const specifier = JSON.stringify(target.startsWith(".") ? target : `./${target}`);
    imports
      .get(from)
      .push(
        fixture.typeOnly
          ? `import type { Target as ImportedTarget } from ${specifier};`
          : `import ${specifier};`,
      );
  }
  if (fixture.library) imports.set(entry, [`import ${JSON.stringify(fixture.library)};`]);
  for (const [file, lines] of imports) {
    const destination = join(directory, file);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(
      destination,
      `${lines.join("\n")}\nexport const marker = true;\nexport type Target = { value: string };\n`,
    );
  }
  const result = spawnSync(
    process.execPath,
    [
      cruiser,
      "--config",
      join(root, "packages/config/depcruise.cjs"),
      "--output-type",
      "json",
      join(directory, entry),
    ],
    { cwd: root, encoding: "utf8" },
  );
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    throw new Error(`${fixture.name}: cruiser did not produce JSON: ${result.stderr}`);
  }
  const rules = report.summary.violations.map((violation) => violation.rule.name);
  if (fixture.rule) {
    if (
      ![0, 1].includes(result.status) ||
      !rules.includes(fixture.rule) ||
      !report.summary.violations.some(
        (violation) => violation.rule.name === fixture.rule && violation.rule.severity === "error",
      )
    ) {
      throw new Error(
        `${fixture.name}: expected ${fixture.rule}; got ${rules.join(", ")} (${result.status})`,
      );
    }
    covered.add(fixture.rule);
  } else if (result.status !== 0 || rules.length) {
    throw new Error(`${fixture.name}: allowed composition failed: ${rules.join(", ")}`);
  }
}
for (const rule of config.forbidden) {
  if (!covered.has(rule.name)) throw new Error(`No negative fixture proves ${rule.name}`);
}

const guardOptions = {
  expected: ["probe.ts"],
  diagnostics: "",
  version: "6.0.3",
  root,
};
const cleanReport = {
  modules: [{ source: "probe.ts", dependencies: [] }],
  summary: { violations: [] },
};
if (boundaryIssues(cleanReport, guardOptions).length) throw new Error("Clean coverage rejected.");
const guardCases = [
  [cleanReport, { ...guardOptions, version: "7.0.2" }, "unsupported-typescript"],
  [
    cleanReport,
    { ...guardOptions, diagnostics: "missing-tsc-transpiler: TypeScript sources skipped" },
    "skipped-typescript",
  ],
  [cleanReport, { ...guardOptions, expected: ["missing.ts"] }, "skipped-typescript"],
  [
    {
      modules: [
        { source: "probe.ts", dependencies: [{ module: "./missing.ts", couldNotResolve: true }] },
      ],
      summary: { violations: [] },
    },
    guardOptions,
    "unresolved-typescript",
  ],
  [
    {
      modules: [
        { source: "probe.mjs", dependencies: [{ module: "./missing.ts", couldNotResolve: true }] },
      ],
      summary: { violations: [] },
    },
    { ...guardOptions, expected: [] },
    "unresolved-typescript",
  ],
  [{}, guardOptions, "invalid-boundary-report"],
];
for (const [report, options, code] of guardCases) {
  if (!boundaryIssues(report, options).some((issue) => issue.startsWith(code))) {
    throw new Error(`Fail-closed guard not enforced: ${code}`);
  }
}
const checker = fileURLToPath(new URL("./check-boundaries.mjs", import.meta.url));
const violation = join(runDirectory, "atoms-no-up/packages/ui/src/atoms/Probe/index.ts");
const rejected = spawnSync(process.execPath, [checker, violation], { cwd: root, encoding: "utf8" });
if (rejected.status !== 1 || !rejected.stderr.includes("atoms-no-up")) {
  throw new Error("The production boundary command did not fail on a deliberate layer violation.");
}
const unresolved = join(runDirectory, "unresolved/probe.ts");
await mkdir(dirname(unresolved), { recursive: true });
await writeFile(unresolved, 'import "./missing.ts";\n');
const missing = spawnSync(process.execPath, [checker, unresolved], { cwd: root, encoding: "utf8" });
if (missing.status !== 1 || !missing.stderr.includes("unresolved-typescript")) {
  throw new Error("The production boundary command accepted an unresolved TypeScript source.");
}

const biomeCases = [
  ["blocked-lucide", "packages/shell/src/probe.ts", "lucide-react", true],
  ["allowed-lucide", "packages/icons/src/sets/lucide.ts", "lucide-react", false],
  ["blocked-material", "packages/ui/src/probe.ts", "material-icon-theme", true],
  ["allowed-material", "packages/icons/scripts/probe.ts", "material-icon-theme", false],
  ["blocked-codicons", "packages/icons/src/probe.ts", "@vscode/codicons", true],
  ["blocked-deep-import", "apps/web/src/probe.ts", "@burn/ui/src/atoms/Button", true],
];
for (const [name, entry, library, blocked] of biomeCases) {
  const directory = join(runDirectory, name);
  const file = join(directory, entry);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `import ${JSON.stringify(library)};\n`);
  await writeFile(
    join(directory, "biome.json"),
    JSON.stringify({
      ...biomeConfig,
      root: true,
      files: { ignoreUnknown: true, includes: ["**"] },
    }),
  );
  const result = spawnSync(process.execPath, [biome, "lint", "--config-path", directory, file], {
    cwd: directory,
    encoding: "utf8",
  });
  const diagnostic = result.stdout + result.stderr;
  if (
    blocked
      ? result.status !== 1 || !diagnostic.includes("noRestrictedImports")
      : result.status !== 0
  ) {
    throw new Error(`${name}: unexpected Biome result (${result.status}): ${diagnostic}`);
  }
}

const styleCases = [
  ["color: #ffffff", true],
  ["padding: 7px", true],
  ["transition-duration: 99ms", true],
  ["z-index: 12", true],
  ["opacity: 0.5", true],
  ["color: rgb(255 0 0)", true],
  ["color: var(--text) red", true],
  ["border-color: solid", true],
  ["border: 1px solid var(--border)", true],
  ["border: var(--border-width) solid #ffffff", true],
  ["outline: 2px solid var(--focus-ring)", true],
  ["transition-duration: opacity", true],
  ["padding: 1px var(--space-1)", true],
  ["padding: calc(var(--space-1) + 5px)", true],
  ["color: var(--text) !important", true],
  ["color: var(--text); padding: var(--pane-pad-x); margin: 0", false],
  ["fill: currentColor; background: transparent; line-height: inherit", false],
  ["border: var(--border-width) solid var(--border)", false],
  ["font: var(--weight-regular) var(--text-md) / var(--leading-ui) var(--font-ui)", false],
  ["transition: opacity var(--motion-fast) var(--ease)", false],
  [
    "outline: var(--focus-width) solid var(--focus-ring); outline-offset: var(--focus-offset)",
    false,
  ],
  ["padding: var(--pane-pad-y) var(--pane-pad-x); border-radius: var(--radius-control)", false],
];
for (const [declarations, blocked] of styleCases) {
  const result = await stylelint.lint({
    code: `.probe { ${declarations}; }`,
    codeFilename: join(root, "packages/ui/fixture.module.css"),
    configFile: join(root, "packages/config/stylelint.config.mjs"),
  });
  if (result.errored !== blocked) {
    throw new Error(
      `CSS fixture ${JSON.stringify(declarations)}: expected ${blocked ? "rejection" : "acceptance"}`,
    );
  }
  if (
    blocked &&
    !result.results.some((item) =>
      item.warnings.some((warning) =>
        ["scale-unlimited/declaration-strict-value", "declaration-no-important"].includes(
          warning.rule,
        ),
      ),
    )
  )
    throw new Error("CSS fixture failed for an unexpected rule.");
}
process.stdout.write(
  `Proved ${covered.size} boundary/library rules, ${guardCases.length} fail-closed guards, 2 real CLI failures, ${biomeCases.length} Biome fences and ${styleCases.length} CSS cases, including allowed compositions.\n`,
);
