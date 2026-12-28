// BW-03-05: every theme meets the contrast rules 04 lists (07-themes, "Rules every theme must
// pass"). The rules are read from 04, so the handbook and this test cannot disagree.
import { readdirSync, readFileSync } from "node:fs";
import { opacity } from "@burn/tokens";
import { describe, expect, it } from "vitest";
import { parseTheme, type Theme } from "../src/schema";

const doc = readFileSync(new URL("../../../docs/04-design-tokens.md", import.meta.url), "utf8");

interface Rule {
  text: string;
  on: string;
  min: number;
}

function rules(): Rule[] {
  const line = doc.split("\n").find((row) => row.startsWith("**Contrast rules the values pass**"));
  if (!line) throw new Error("04 lists no contrast rules");
  return line
    .slice(line.indexOf(":") + 1)
    .replace(/\.\s*$/, "")
    .split(";")
    .map((rule) => {
      const match = rule.trim().match(/^([a-z0-9-]+) on ([a-z0-9-]+) ≥ ([\d.]+)$/);
      if (!match) throw new Error(`unreadable contrast rule "${rule.trim()}"`);
      return { text: match[1] as string, on: match[2] as string, min: Number(match[3]) };
    });
}

/** Pairs 04 waives for a theme, by its name: "a on b". The generator keeps the list honest. */
function waivers(name: string) {
  const line = doc.split("\n").find((row) => row.startsWith(`**Waived for ${name}**`));
  if (!line) return new Set<string>();
  return new Set(
    line
      .slice(line.indexOf(":") + 1)
      .split(";")
      .map((item) => item.trim().split(" is ")[0] as string),
  );
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio of two colours. Alpha, if any, is ignored: no rule pairs a tint. */
function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

const directory = new URL("../src/themes/", import.meta.url);
const themes: Theme[] = readdirSync(directory)
  .filter((file) => file.endsWith(".json"))
  .map((file) => parseTheme(JSON.parse(readFileSync(new URL(file, directory), "utf8"))));

/** Every pair in `theme` that misses its rule, named "text on surface: ratio < minimum". */
function failures(theme: Theme, list: readonly Rule[] = rules()) {
  const skipped = waivers(theme.name);
  return list
    .filter((rule) => !skipped.has(`${rule.text} on ${rule.on}`))
    .flatMap((rule) => {
      const ratio = contrast(theme.colors[rule.text] as string, theme.colors[rule.on] as string);
      return ratio < rule.min
        ? [`${rule.text} on ${rule.on}: ${ratio.toFixed(2)} < ${rule.min}`]
        : [];
    });
}

describe("contrast", () => {
  it("reads the rules from 04, including AA text, large text, focus ring and selection", () => {
    const list = rules();
    expect(list.length).toBeGreaterThan(90);
    const find = (text: string, on: string) =>
      list.find((rule) => rule.text === text && rule.on === on)?.min;
    expect(find("text", "surface-2")).toBe(4.5);
    expect(find("focus-ring", "surface-1")).toBe(3);
    expect(find("icon-fg", "surface-0")).toBe(3);
    expect(find("selection-bg", "surface-1")).toBe(1.3);
  });

  it("finds the three built-in themes", () => {
    expect(themes.map((theme) => theme.id).sort()).toEqual([
      "burn-dark",
      "rugburn-dark",
      "rugburn-light",
    ]);
  });

  it.each(themes.map((theme) => [theme.name, theme] as const))(
    "%s passes every rule",
    (_, theme) => {
      expect(failures(theme)).toEqual([]);
    },
  );

  it.each(themes.map((theme) => [theme.name, theme] as const))(
    "%s keeps a glyph at rest in the bar at 3 to 1 (BW-07-31)",
    (_, theme) => {
      const [glyph, bar] = [theme.colors["text-muted"], theme.colors["surface-0"]] as [
        string,
        string,
      ];
      const share = Number(opacity.opacityRest);
      const channel = (hex: string, start: number) =>
        Number.parseInt(hex.slice(start, start + 2), 16);
      const seen = [1, 3, 5].map((start) =>
        Math.round(channel(glyph, start) * share + channel(bar, start) * (1 - share))
          .toString(16)
          .padStart(2, "0"),
      );
      expect(contrast(`#${seen.join("")}`, bar)).toBeGreaterThanOrEqual(3);
    },
  );

  it("names the pair that fails", () => {
    const [theme] = themes as [Theme];
    const dim = {
      ...theme,
      colors: { ...theme.colors, "text-muted": theme.colors["surface-2"] as string },
    };
    expect(failures(dim)).toContain("text-muted on surface-2: 1.00 < 4.5");
  });
});
