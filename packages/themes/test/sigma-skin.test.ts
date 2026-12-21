import { describe, expect, it } from "vitest";
import { builtinThemes } from "../src/builtins";
import { colorTokens } from "../src/schema";
import { sigmaSkin, skinNodeKinds } from "../src/skins/sigma";

const hex = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;

/** Every string a skin holds, with where it is. */
function colours(value: unknown, at = "skin"): [string, string][] {
  if (typeof value === "string") return [[at, value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => colours(item, `${at}[${index}]`));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => colours(item, `${at}.${key}`));
  }
  return [];
}

describe("sigma skin", () => {
  it.each(builtinThemes.map((theme) => [theme.name, theme] as const))(
    "%s gives a complete skin of hex colours",
    (_, theme) => {
      const skin = sigmaSkin(theme);
      const { label, ...colourParts } = skin;
      for (const [where, value] of colours(colourParts)) expect(value, where).toMatch(hex);
      expect(label.color).toMatch(hex);
      expect(label.halo).toMatch(hex);
      expect(Object.keys(skin.kind)).toEqual([...skinNodeKinds]);
      expect(skin.groups).toHaveLength(
        colorTokens.filter((token) => token.startsWith("viz-group-")).length,
      );
      expect(label.font).toContain("Geist Mono");
      expect(label.size).toBeGreaterThan(0);
    },
  );

  it("takes each colour from the theme's tokens", () => {
    const [theme] = builtinThemes;
    if (!theme) throw new Error("no built-in theme");
    const skin = sigmaSkin(theme);
    expect(skin.node.selected).toBe(theme.colors["map-node-selected"]);
    expect(skin.edge.active).toBe(theme.colors["map-edge-active"]);
    expect(skin.kind.wallet).toBe(theme.colors["kind-wallet"]);
    expect(skin.groups[0]).toBe(theme.colors["viz-group-1"]);
    expect(skin.tier.hypothesis).toBe(theme.colors["evidence-hypothesis"]);
  });

  it("changes with the theme, so a switch is a new skin and nothing else", () => {
    const [dark, , light] = builtinThemes;
    if (!dark || !light) throw new Error("missing built-in themes");
    const a = sigmaSkin(dark);
    const b = sigmaSkin(light);
    expect(a.background).not.toBe(b.background);
    expect(a.label.color).not.toBe(b.label.color);
    expect(sigmaSkin(dark)).toEqual(a);
  });
});
