import { mkdir, writeFile } from "node:fs/promises";
import { colors } from "../src/color.ts";
import { motion } from "../src/motion.ts";
import { opacity } from "../src/opacity.ts";
import { radii, shadows } from "../src/radius.ts";
import { breakpoints, sizes } from "../src/size.ts";
import { spacing } from "../src/space.ts";
import { typography } from "../src/type.ts";
import { zIndex } from "../src/z.ts";

const tokens = {
  ...colors,
  ...typography,
  ...spacing,
  ...sizes,
  ...radii,
  ...motion,
  ...zIndex,
  ...opacity,
  ...shadows.dark,
  ...breakpoints,
};

function cssName(name: string) {
  return `--${name
    .replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    .replace(/([a-z])(\d+)$/, (_, letter: string, digits: string) =>
      letter === "h" ? `${letter}${digits}` : `${letter}-${digits}`,
    )}`;
}

function cssDeclarations(values: Record<string, string | number>, indent = "  ") {
  return Object.entries(values)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => `${indent}${cssName(name)}: ${value};`)
    .join("\n");
}

function literalType(value: unknown): string {
  if (Array.isArray(value)) return `readonly [${value.map(literalType).join(", ")}]`;
  if (value && typeof value === "object") {
    return `{\n${Object.entries(value)
      .map(([key, item]) => `readonly ${JSON.stringify(key)}: ${literalType(item)};`)
      .join("\n")}\n}`;
  }
  if (typeof value === "string" || typeof value === "number") return JSON.stringify(value);
  throw new Error("Unsupported token value.");
}

const { bpMobile: _bpMobile, ...cssTokens } = tokens;
const reducedMotion = Object.fromEntries(
  Object.entries(motion)
    .filter(([, value]) => value.endsWith("ms"))
    .map(([name]) => [name, "0ms"]),
);
const css = [
  `:root {\n${cssDeclarations(cssTokens)}\n}`,
  `[data-polarity="light"] {\n${cssDeclarations(shadows.light)}\n}`,
  `@media (prefers-reduced-motion: reduce) {\n  :root {\n${cssDeclarations(reducedMotion, "    ")}\n  }\n}`,
].join("\n\n");

const data = {
  colors,
  typography,
  spacing,
  sizes,
  radii,
  motion,
  zIndex,
  opacity,
  shadows,
  breakpoints,
  tokens,
  tokenNames: Object.keys(tokens).sort(),
};
const js = [
  "function freeze(value) {",
  '  if (value && typeof value === "object") {',
  "    Object.values(value).forEach(freeze);",
  "    Object.freeze(value);",
  "  }",
  "  return value;",
  "}",
  ...Object.entries(data).map(
    ([name, value]) => `export const ${name} = freeze(${JSON.stringify(value, null, 2)});`,
  ),
].join("\n");
const types = [
  ...Object.entries(data).map(
    ([name, value]) => `export declare const ${name}: ${literalType(value)};`,
  ),
  "export type TokenName = keyof typeof tokens;",
  "export type ColorToken = keyof typeof colors;",
  "export type SizeToken = keyof typeof sizes;",
  "export type MotionToken = keyof typeof motion;",
].join("\n");

const destination = new URL("../dist/", import.meta.url);
await mkdir(destination, { recursive: true });
await Promise.all(
  [
    ["tokens.css", css],
    ["tokens.js", js],
    ["tokens.d.ts", types],
  ].map(([name, content]) => writeFile(new URL(name, destination), `${content}\n`, "utf8")),
);
process.stdout.write(
  `Built ${data.tokenNames.length} tokens into CSS, JavaScript and declarations.\n`,
);
