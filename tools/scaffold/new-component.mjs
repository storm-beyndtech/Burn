// pnpm new:component <layer> <Name> [--dry-run]
// Creates the six convention files (03-folder-structure, "Files per component") from the
// templates beside this script and docs/templates/component-README.md, then adds the export
// line to the layer barrel.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const shown = (path) => relative(root, path).replaceAll("\\", "/");
const templates = fileURLToPath(new URL("./templates/", import.meta.url));

// layer → folder, story title, and the README "Layer" value.
export const layers = {
  atoms: { dir: "packages/ui/src/atoms", title: "Atoms", readme: "atom" },
  molecules: { dir: "packages/ui/src/molecules", title: "Molecules", readme: "molecule" },
  organisms: { dir: "packages/ui/src/organisms", title: "Organisms", readme: "organism" },
  viewers: { dir: "packages/viewers/src", title: "Viewers", readme: "viewer" },
  "viz-parts": { dir: "packages/viz/src/parts", title: "Viz/Parts", readme: "viz" },
  "viz-views": { dir: "packages/viz/src/views", title: "Viz/Views", readme: "viz" },
  "shell-views": { dir: "packages/shell/src/views", title: "Shell/Views", readme: "view" },
};

const files = [
  ["Name.tsx.tmpl", (name) => `${name}.tsx`],
  ["Name.module.css.tmpl", (name) => `${name}.module.css`],
  ["Name.test.tsx.tmpl", (name) => `${name}.test.tsx`],
  ["Name.stories.tsx.tmpl", (name) => `${name}.stories.tsx`],
  ["index.ts.tmpl", () => "index.ts"],
];

export const kebab = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1-$2")
    .toLowerCase();

const fill = (text, name, layer) =>
  text
    .replaceAll("__Name__", name)
    .replaceAll("__kebab__", kebab(name))
    .replaceAll("__Title__", layer.title);

function readme(template, name, layer) {
  return template
    .replace("# <Name>", `# ${name}`)
    .replace("**Layer:** atom | molecule | organism | viewer | viz", `**Layer:** ${layer.readme}`);
}

// Adds `export * from "./Name";` and keeps the export lines sorted.
export function withExport(barrel, name) {
  const line = `export * from "./${name}";`;
  const lines = barrel.split("\n").filter((text) => text !== "" && text !== "export {};");
  if (lines.includes(line)) throw new Error(`The barrel already exports ${name}.`);
  const comments = lines.filter((text) => !text.startsWith("export "));
  const exports = [...lines.filter((text) => text.startsWith("export ")), line].sort();
  return `${[...comments, ...exports].join("\n")}\n`;
}

export async function plan(layerName, name) {
  const layer = layers[layerName];
  if (!layer) {
    throw new Error(`Unknown layer "${layerName}". Use one of: ${Object.keys(layers).join(", ")}.`);
  }
  if (!/^[A-Z][A-Za-z0-9]*$/.test(name ?? "")) {
    throw new Error(`"${name}" is not a PascalCase component name.`);
  }
  const folder = join(root, layer.dir, name);
  const barrel = join(root, layer.dir, "index.ts");
  if (existsSync(folder)) throw new Error(`${shown(folder)} already exists.`);
  if (!existsSync(barrel)) {
    throw new Error(
      `${shown(barrel)} is missing. The ticket that creates this package creates it.`,
    );
  }
  const writes = [];
  for (const [template, target] of files) {
    const text = await readFile(join(templates, template), "utf8");
    writes.push([join(folder, target(name)), fill(text, name, layer)]);
  }
  const readmeTemplate = await readFile(join(root, "docs/templates/component-README.md"), "utf8");
  writes.push([join(folder, "README.md"), readme(readmeTemplate, name, layer)]);
  writes.push([barrel, withExport(await readFile(barrel, "utf8"), name)]);
  return writes;
}

async function main(args) {
  const dryRun = args.includes("--dry-run");
  const [layerName, name] = args.filter((arg) => arg !== "--dry-run");
  const writes = await plan(layerName, name);
  for (const [path, text] of writes) {
    if (!dryRun) {
      await mkdir(join(path, ".."), { recursive: true });
      await writeFile(path, text);
    }
    process.stdout.write(`${dryRun ? "would write" : "wrote"} ${shown(path)}\n`);
  }
  if (!dryRun) format(writes.map(([path]) => path));
}

// Biome's safe fixes (format, sorted exports), so generated files pass `pnpm lint` as written.
function format(paths) {
  const biome = join(root, "node_modules/@biomejs/biome/bin/biome");
  const result = spawnSync(process.execPath, [biome, "check", "--write", ...paths], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Biome could not format the new files:\n${result.stdout}${result.stderr}`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`new:component: ${error.message}\n`);
    process.exit(1);
  });
}
