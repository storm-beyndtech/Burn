import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { shadows, tokenNames, tokens } from "../src";

const root = new URL("../", import.meta.url);
const handbook = readFileSync(new URL("../../docs/04-design-tokens.md", root), "utf8");

function readTables() {
  const defaults: Record<string, string | number> = {};
  const lightShadows: Record<string, string> = {};
  const colors: string[] = [];

  for (const line of handbook.split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const cells = line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    const names = [...(cells[0]?.matchAll(/`(--[a-z\d-]+|bp-mobile)`/g) ?? [])].map(
      (match) => match[1],
    );
    if (!names.length) continue;

    // Colour rows: Token | Role | Burn Dark | Rugburn Dark | Rugburn Light. Burn Dark is the M2 default.
    if (cells.length === 5) {
      const burnDark = cells[2]?.match(/`([^`]+)`/)?.[1];
      if (!burnDark) throw new Error(`Missing Burn Dark value: ${line}`);
      defaults[names[0]] = burnDark;
      colors.push(names[0]);
      continue;
    }

    // Shadow rows: Token | Use | Dark polarity | Light polarity.
    if (cells.length === 4) {
      const dark = cells[2]?.match(/`([^`]+)`/)?.[1];
      const light = cells[3]?.match(/`([^`]+)`/)?.[1];
      if (!dark || !light) throw new Error(`Missing polarity values: ${line}`);
      if (!names[0].startsWith("--shadow-")) throw new Error(`Unexpected four-column row: ${line}`);
      defaults[names[0]] = dark;
      lightShadows[names[0]] = light;
      continue;
    }

    const raw = cells[1];
    if (!raw) throw new Error(`Missing value: ${line}`);
    const quoted = [...raw.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    const numeric = raw.match(/^-?\d+(?:\.\d+)?(?:px|ms)?/)?.[0];
    const values =
      names.length === 1 && numeric
        ? [numeric]
        : quoted.length
          ? quoted
          : names.length > 1
            ? raw.split(" / ")
            : [raw.split(" (")[0]];

    names.forEach((name, index) => {
      const rawValue = values[index];
      const value = quoted.length
        ? rawValue
        : (rawValue?.match(/^-?\d+(?:\.\d+)?(?:px|ms)?(?=\s|$)/)?.[0] ?? rawValue);
      if (!value) throw new Error(`Missing grouped value: ${line}`);
      defaults[name] = name === "bp-mobile" ? Number.parseFloat(value) : value;
    });
  }

  return { defaults, lightShadows, colors };
}

const expected = readTables();
const camelCase = (name: string) =>
  name.replace(/^--/, "").replace(/-([a-z\d])/g, (_, letter: string) => letter.toUpperCase());

function declarations(block: string) {
  return Object.fromEntries(
    [...block.matchAll(/^\s*(--[\w-]+): (.+);$/gm)].map((match) => [match[1], match[2]]),
  );
}

let css: string;

beforeAll(() => {
  execFileSync(process.execPath, ["--experimental-strip-types", "scripts/build.ts"], {
    cwd: fileURLToPath(root),
    stdio: "pipe",
  });
  css = readFileSync(new URL("dist/tokens.css", root), "utf8");
});

describe("handbook token contract", () => {
  it("matches every source name and default value, without extra tokens", () => {
    expect(tokens).toEqual(
      Object.fromEntries(
        Object.entries(expected.defaults).map(([name, value]) => [camelCase(name), value]),
      ),
    );
    expect(tokenNames).toMatchSnapshot();
  });

  it("emits every CSS token exactly and keeps the breakpoint JS-only", () => {
    const block = css.match(/^:root \{\n([\s\S]*?)\n\}/m)?.[1];
    expect(block).toBeDefined();
    const { "bp-mobile": breakpoint, ...cssDefaults } = expected.defaults;
    expect(declarations(block ?? "")).toEqual(cssDefaults);
    expect(tokens.bpMobile).toBe(breakpoint);
    expect(css).not.toContain("--bp-mobile");
  });

  it("changes only shadows for light polarity, never the M2 colour defaults", () => {
    const block = css.match(/\[data-polarity="light"\] \{\n([\s\S]*?)\n\}/)?.[1];
    expect(block).toBeDefined();
    expect(declarations(block ?? "")).toEqual(expected.lightShadows);
    expect(shadows.light).toEqual(
      Object.fromEntries(
        Object.entries(expected.lightShadows).map(([name, value]) => [camelCase(name), value]),
      ),
    );
    for (const name of expected.colors) expect(block).not.toContain(`${name}:`);
  });

  it("zeros every duration for reduced motion", () => {
    const block = css.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]+)\}\s*$/)?.[1];
    const durations = Object.entries(expected.defaults)
      .filter(([, value]) => typeof value === "string" && /^\d+(?:\.\d+)?ms$/.test(value))
      .map(([name]) => [name, "0ms"]);
    expect(declarations(block ?? "")).toEqual(Object.fromEntries(durations));
  });

  it("emits deterministic, importable JavaScript and typed declarations", async () => {
    const files = ["tokens.css", "tokens.js", "tokens.d.ts"];
    const before = files.map((file) => readFileSync(new URL(`dist/${file}`, root)));
    execFileSync(process.execPath, ["--experimental-strip-types", "scripts/build.ts"], {
      cwd: fileURLToPath(root),
      stdio: "pipe",
    });
    files.forEach((file, index) => {
      expect(readFileSync(new URL(`dist/${file}`, root)).equals(before[index])).toBe(true);
    });
    const built = await import(new URL("dist/tokens.js", root).href);
    expect(built.tokens).toEqual(tokens);
    expect(built.tokenNames).toEqual(tokenNames);
    expect(Object.isFrozen(built.tokens)).toBe(true);
    const types = readFileSync(new URL("dist/tokens.d.ts", root), "utf8");
    expect(types).toContain("export type ColorToken = keyof typeof colors;");
    expect(types).toContain("export type TokenName = keyof typeof tokens;");
  });

  // A cold TypeScript compile: about 5s on a busy CI runner, vitest's whole default limit.
  it("compiles its public declarations and rejects unknown names and mutation", () => {
    const compiler = fileURLToPath(new URL("../../node_modules/typescript/bin/tsc", root));
    expect(() =>
      execFileSync(process.execPath, [compiler, "--noEmit", "--project", "test/tsconfig.json"], {
        cwd: fileURLToPath(root),
        stdio: "pipe",
      }),
    ).not.toThrow();
  }, 30_000);
});
