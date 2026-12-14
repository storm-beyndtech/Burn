// Lets plain Node load the case-model's TypeScript source, whose imports leave out the `.ts`
// extension as the bundler expects: a relative import with no extension is tried with `.ts`, then
// as a folder's `index.ts`. Node strips the types itself (Node 22.18 and later).
import { existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const isFile = (url) =>
  url.protocol === "file:" &&
  existsSync(fileURLToPath(url)) &&
  statSync(fileURLToPath(url)).isFile();

export async function resolve(specifier, context, next) {
  if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL) {
    for (const suffix of [".ts", "/index.ts"]) {
      const url = new URL(specifier + suffix, context.parentURL);
      if (isFile(url)) return next(url.href, context);
    }
  }
  return next(specifier, context);
}
