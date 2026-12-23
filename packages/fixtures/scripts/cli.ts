/**
 * Writes the fixtures: `pnpm fixtures:gen --seed 1` (seed 1 when left out) replaces
 * packages/fixtures/generated/launch-desk/, worst-case/, adversarial/ and crew/.
 */
import { generateAdversarial } from "./adversarial.ts";
import { generateCrew } from "./crew.ts";
import { type GeneratedCase, generateLaunchDesk } from "./generate.ts";
import { generateWorstCase } from "./worst-case.ts";

/** Node pieces, typed narrowly: the package has no Node types. */
interface Platform {
  console: { log(message: string): void; error(message: string): void };
  URL: new (path: string, base: string | object) => object;
  process: {
    argv: string[];
    exitCode?: number;
    getBuiltinModule(id: "node:fs"): {
      rmSync(path: object, options: { recursive: true; force: true }): void;
      mkdirSync(path: object, options: { recursive: true }): void;
      writeFileSync(path: object, data: string): void;
    };
  };
}
const platform = globalThis as unknown as Platform;
const fs = platform.process.getBuiltinModule("node:fs");
const here = (import.meta as unknown as { url: string }).url;

function write(name: string, generated: GeneratedCase): void {
  const root = new platform.URL(`../generated/${name}/`, here);
  fs.rmSync(root, { recursive: true, force: true });
  for (const file of generated.files) {
    const target = new platform.URL(file.path, root);
    fs.mkdirSync(new platform.URL("./", target), { recursive: true });
    fs.writeFileSync(target, file.content);
  }
  for (const folder of generated.emptyFolders) {
    fs.mkdirSync(new platform.URL(`${folder}/`, root), { recursive: true });
  }
  platform.console.log(
    `Wrote ${generated.files.length} files and ${generated.emptyFolders.length} empty folders to packages/fixtures/generated/${name}.`,
  );
}

const argv = platform.process.argv;
const flag = argv.indexOf("--seed");
const seed = flag > -1 ? Number(argv[flag + 1]) : 1;
if (!Number.isInteger(seed) || seed < 0) {
  platform.console.error("--seed takes a whole number, for example --seed 1");
  platform.process.exitCode = 1;
} else {
  write("launch-desk", { files: await generateLaunchDesk(seed), emptyFolders: [] });
  write("worst-case", await generateWorstCase(seed));
  write("adversarial", generateAdversarial(seed));
  write("crew", await generateCrew(seed));
}
