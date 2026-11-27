import { access, readdir, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const docs = fileURLToPath(new URL("../../docs/", import.meta.url));

async function markdownFiles(directory) {
  const files = [];
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await markdownFiles(path)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    }
  }

  return files;
}

const failures = [];
const files = await markdownFiles(docs);
let checked = 0;

for (const file of files) {
  const lines = (await readFile(file, "utf8")).split(/\r?\n/);
  let fence;

  for (const [index, line] of lines.entries()) {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) {
        fence = marker[1];
      } else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) {
        fence = undefined;
      }
      continue;
    }
    if (fence) continue;

    const inline = line.matchAll(/!?\[[^\]\n]*\]\(\s*(?:<([^>\n]+)>|([^\s)]+))/g);
    const references = line.matchAll(/^\s{0,3}\[[^\]]+\]:\s*(?:<([^>\n]+)>|(\S+))/g);

    for (const match of [...inline, ...references]) {
      const target = match[1] ?? match[2];
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(target)) continue;
      const path = target.split(/[?#]/, 1)[0];
      if (!path) continue;
      checked++;

      try {
        await access(resolve(dirname(file), decodeURIComponent(path)));
      } catch {
        const location = relative(process.cwd(), file).replaceAll("\\", "/");
        failures.push(`${location}:${index + 1}: ${target}`);
      }
    }
  }
}

if (failures.length) {
  process.stderr.write(`Broken relative links (${failures.length}):\n${failures.join("\n")}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`Checked ${checked} relative links in ${files.length} Markdown files.\n`);
}
