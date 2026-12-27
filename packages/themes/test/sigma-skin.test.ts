import { describe, expect, it } from "vitest";
import { builtinThemes } from "../src/builtins";
import { colorTokens } from "../src/schema";
import { sigmaSkin, skinNodeKinds } from "../src/skins/sigma";

const hex = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;

/** A `#rrggbb` colour in CIE Lab (D65), for telling colours apart as the eye does. */
function lab(colour: string): [number, number, number] {
  const channel = (at: number) => {
    const value = Number.parseInt(colour.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [channel(1), channel(3), channel(5)];
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const degrees = (angle: number) => {
  const value = (angle * 180) / Math.PI;
  return value < 0 ? value + 360 : value;
};

/** CIEDE2000 colour difference (Sharma, Wu and Dalal, 2005), with kL = kC = kH = 1. */
function deltaE2000(one: string, two: string) {
  const [l1, a1, b1] = lab(one);
  const [l2, a2, b2] = lab(two);
  const chroma = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(chroma ** 7 / (chroma ** 7 + 25 ** 7)));
  const p1 = (1 + g) * a1;
  const p2 = (1 + g) * a2;
  const c1 = Math.hypot(p1, b1);
  const c2 = Math.hypot(p2, b2);
  const h1 = c1 === 0 ? 0 : degrees(Math.atan2(b1, p1));
  const h2 = c2 === 0 ? 0 : degrees(Math.atan2(b2, p2));
  let dh = 0;
  if (c1 * c2 !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360;
    else if (dh < -180) dh += 360;
  }
  const dL = l2 - l1;
  const dC = c2 - c1;
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin(radians(dh / 2));
  const meanL = (l1 + l2) / 2;
  const meanC = (c1 + c2) / 2;
  let meanH = h1 + h2;
  if (c1 * c2 !== 0) {
    if (Math.abs(h1 - h2) <= 180) meanH = (h1 + h2) / 2;
    else meanH = h1 + h2 < 360 ? (h1 + h2 + 360) / 2 : (h1 + h2 - 360) / 2;
  }
  const t =
    1 -
    0.17 * Math.cos(radians(meanH - 30)) +
    0.24 * Math.cos(radians(2 * meanH)) +
    0.32 * Math.cos(radians(3 * meanH + 6)) -
    0.2 * Math.cos(radians(4 * meanH - 63));
  const sL = 1 + (0.015 * (meanL - 50) ** 2) / Math.sqrt(20 + (meanL - 50) ** 2);
  const sC = 1 + 0.045 * meanC;
  const sH = 1 + 0.015 * meanC * t;
  const rotation =
    -2 *
    Math.sqrt(meanC ** 7 / (meanC ** 7 + 25 ** 7)) *
    Math.sin(radians(60 * Math.exp(-(((meanH - 275) / 25) ** 2))));
  return Math.sqrt(
    (dL / sL) ** 2 + (dC / sC) ** 2 + (dH / sH) ** 2 + rotation * (dC / sC) * (dH / sH),
  );
}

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
      expect(label.muted).toMatch(hex);
      expect(Object.keys(skin.kind)).toEqual([...skinNodeKinds]);
      expect(skin.groups).toHaveLength(
        colorTokens.filter((token) => token.startsWith("viz-group-")).length,
      );
      expect(label.font).toContain("Geist Mono");
      expect(label.words).toMatch(/^"Geist"/);
      expect(label.size).toBeGreaterThan(0);
    },
  );

  it("takes each colour from the theme's tokens", () => {
    const [theme] = builtinThemes;
    if (!theme) throw new Error("no built-in theme");
    const skin = sigmaSkin(theme);
    expect(skin.node.selected).toBe(theme.colors["map-node-selected"]);
    expect(skin.edge.active).toBe(theme.colors["map-edge-active"]);
    expect(skin.edge.tip).toBe(theme.colors["ember-tip"]);
    expect(skin.edge.current).toBe(theme.colors["map-current"]);
    expect(skin.kind.wallet).toBe(theme.colors["kind-wallet"]);
    expect(skin.groups[0]).toBe(theme.colors["viz-group-1"]);
    expect(skin.tier.hypothesis).toBe(theme.colors["evidence-hypothesis"]);
  });

  it("measures colour difference as CIEDE2000", () => {
    // Pairs from Sharma, Wu and Dalal's test data, given here as sRGB, checked against their ΔE00.
    expect(deltaE2000("#000000", "#000000")).toBe(0);
    expect(deltaE2000("#ffffff", "#000000")).toBeCloseTo(100, 0);
    expect(deltaE2000("#ff0000", "#0000ff")).toBeCloseTo(52.88, 1);
    expect(deltaE2000("#ff751a", "#d9501a")).toBeCloseTo(deltaE2000("#d9501a", "#ff751a"), 10);
  });

  it.each(builtinThemes.map((theme) => [theme.name, theme] as const))(
    "%s gives each role its own token, clear of the tiers, the ember and the map's colours",
    (_, theme) => {
      const skin = sigmaSkin(theme);
      expect(skin.role).toEqual({
        payer: theme.colors["role-payer"],
        signer: theme.colors["role-signer"],
        cosigner: theme.colors["role-cosigner"],
      });
      const others: Record<string, string> = {
        ...skin.tier,
        ember: theme.colors.ember as string,
        "node at rest": skin.node.rest,
        "selected node": skin.node.selected,
        wallet: skin.kind.wallet,
        "edge at rest": skin.edge.rest,
        "active edge": skin.edge.active,
      };
      for (const [role, colour] of Object.entries(skin.role)) {
        for (const [name, other] of Object.entries({ ...skin.role, ...others })) {
          if (name === role) continue;
          // BW-06-22: a CIEDE2000 difference of 20 or more, so no link is taken for another kind.
          expect(deltaE2000(colour, other), `${role} against ${name}`).toBeGreaterThanOrEqual(20);
        }
      }
    },
  );

  it.each(builtinThemes.map((theme) => [theme.name, theme] as const))(
    "%s gives each job its own token, clear of the other jobs and the roles; only passing on is the ember",
    (_, theme) => {
      const skin = sigmaSkin(theme);
      const jobs = Object.entries(skin.job);
      expect(jobs).toHaveLength(5);
      for (const [job, colour] of jobs) {
        expect(colour).toBe(theme.colors[`job-${job}`]);
        const gap = (other: string) => deltaE2000(colour, other);
        // BW-06-36: money on the move is the ember, and so is a wallet that only passes it on.
        const ember = gap(theme.colors.ember as string);
        if (job === "passes-on") expect(ember).toBe(0);
        else expect(ember, `${job} against the ember`).toBeGreaterThan(13);
        for (const [other, value] of jobs) {
          if (other !== job) expect(gap(value), `${job} against ${other}`).toBeGreaterThan(13);
        }
        for (const [other, value] of Object.entries({
          ...skin.role,
          hypothesis: skin.tier.hypothesis,
        })) {
          expect(gap(value), `${job} against ${other}`).toBeGreaterThan(13);
        }
      }
    },
  );

  it.each(builtinThemes.map((theme) => [theme.name, theme] as const))(
    "%s has no job colour near white: each keeps its hue in a dot of two pixels",
    (_, theme) => {
      for (const [job, colour] of Object.entries(sigmaSkin(theme).job)) {
        // BW-06-46: a colour with no weak channel is a tint of white.
        const weakest = Math.min(
          ...[1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16)),
        );
        expect(weakest, `${job} ${colour}`).toBeLessThan(0x90);
      }
    },
  );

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
