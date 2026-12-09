import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const dockviewCss = readFileSync(require.resolve("dockview/dist/styles/dockview.css"), "utf8");
const dockviewJs = readFileSync(
  require.resolve("dockview-core/dist/dockview-core.noStyle.js", {
    paths: [require.resolve("dockview/package.json")],
  }),
  "utf8",
);
const skin = readFileSync(new URL("../src/skins/dockview.css", import.meta.url), "utf8");

// dockview sets these inline per tab or group; the skin must not override them.
const runtime = [
  "--dv-max-tab-rows",
  "--dv-pinned-sticky-left",
  "--dv-tab-group-color",
  "--dv-wrap-vertical-tab-height",
];

const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

// [selector, declarations] for every block, innermost selector first.
function blocks(css: string): [string, string][] {
  const found: [string, string][] = [];
  const selectors: string[] = [];
  let start = 0;
  const text = withoutComments(css);
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "{") {
      selectors.push(text.slice(start, index).trim());
      start = index + 1;
    } else if (text[index] === "}") {
      found.push([selectors.pop() ?? "", text.slice(start, index)]);
      start = index + 1;
    }
  }
  return found;
}

// Variables dockview's own rules read, outside its built-in .dockview-theme-* blocks.
const read = new Set<string>();
for (const [selector, body] of blocks(dockviewCss)) {
  if (/\.dockview-theme-/.test(selector)) continue;
  for (const match of body.matchAll(/var\((--dv-[a-z0-9-]+)/g)) read.add(match[1]);
}

// Variables dockview re-declares on a descendant, which would override the skin's root value.
// `.dockview-spaced` belongs to a theme option Burn does not use; `var(--x, …)` re-reads.
const overrides: [string, string][] = [];
for (const [selector, body] of blocks(dockviewCss)) {
  if (/\.dockview-theme-|\.dockview-spaced/.test(selector)) continue;
  for (const match of body.matchAll(/(--dv-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    if (!match[2].trim().startsWith(`var(${match[1]}`)) overrides.push([selector, match[1]]);
  }
}

const mapped = new Map<string, string>();
for (const [selector, body] of blocks(skin)) {
  if (selector !== ".burn-dockview") continue;
  for (const match of body.matchAll(/(--dv-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    mapped.set(match[1], match[2].trim());
  }
}

const tokensCss = readFileSync(require.resolve("@burn/tokens/tokens.css"), "utf8");
const tokens = new Set(
  [...tokensCss.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((match) => match[1]),
);

describe("dockview skin", () => {
  it("reads the dockview stylesheet and the token list", () => {
    expect(read.size).toBeGreaterThan(40);
    expect(tokens.has("--surface-2")).toBe(true);
  });

  it("maps every variable dockview reads, apart from the runtime ones", () => {
    const unmapped = [...read].filter((name) => !mapped.has(name) && !runtime.includes(name));
    expect(unmapped).toEqual([]);
  });

  it("leaves dockview's runtime variables to dockview", () => {
    for (const name of runtime) {
      expect(dockviewJs, `${name} is no longer set by dockview`).toContain(name);
      expect(mapped.has(name), `${name} must not be mapped`).toBe(false);
    }
  });

  it("maps nothing dockview does not read", () => {
    expect([...mapped.keys()].filter((name) => !read.has(name))).toEqual([]);
  });

  it("uses only Burn tokens", () => {
    for (const [name, value] of mapped) {
      const used = [...value.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((match) => match[1]);
      expect(used.length, `${name} must read a token`).toBeGreaterThan(0);
      for (const token of used) expect(tokens, `${name}: ${token}`).toContain(token);
      expect(value.replace(/var\(--[a-z0-9-]+\)/g, "").trim(), name).toMatch(/^(solid\s*)?$/);
    }
  });

  it("re-declares every variable dockview overrides on a descendant", () => {
    expect(overrides.length).toBeGreaterThan(0);
    const skinBlocks = blocks(skin);
    for (const [selector, name] of overrides) {
      const covered = skinBlocks.some(
        ([skinSelector, body]) =>
          skinSelector.split(",").some((part) => part.trim() === `.burn-dockview ${selector}`) &&
          new RegExp(`${name}\\s*:`).test(body),
      );
      expect(covered, `${selector} sets ${name}`).toBe(true);
    }
  });

  it("has no hex values (08-guardrails)", () => {
    expect(withoutComments(skin)).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});
