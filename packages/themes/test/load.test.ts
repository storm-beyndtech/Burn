import { colors } from "@burn/tokens";
import { describe, expect, it } from "vitest";
import { applyTheme, loadTheme, type ThemeTarget } from "../src/load";
import { parseTheme, ThemeError, tokenName } from "../src/schema";

const target = () => {
  const written = new Map<string, string>();
  const element: ThemeTarget = {
    style: { setProperty: (name: string, value: string | null) => written.set(name, value ?? "") },
    dataset: {},
  };
  return { element, written };
};

const json = (polarity: "dark" | "light") => ({
  id: "rugburn-light",
  name: "Rugburn Light",
  polarity,
  colors: Object.fromEntries(Object.entries(colors).map(([key, value]) => [tokenName(key), value])),
  credits: null,
});

describe("theme loader", () => {
  it("writes every colour token as a CSS variable", () => {
    const { element, written } = target();
    applyTheme(parseTheme(json("dark")), element);
    expect(written.size).toBe(Object.keys(colors).length);
    expect(written.get("--surface-0")).toBe(colors.surface0);
    expect(written.get("--selection-bg-inactive")).toBe(colors.selectionBgInactive);
  });

  it("marks the theme and its polarity, which the light shadows key off", () => {
    const { element } = target();
    loadTheme(json("light"), element);
    expect(element.dataset).toEqual({ theme: "rugburn-light", polarity: "light" });
  });

  it("leaves the target alone when the file is invalid", () => {
    const { element, written } = target();
    const broken = json("dark");
    delete (broken.colors as Record<string, string>).border;
    expect(() => loadTheme(broken, element)).toThrow(ThemeError);
    expect(() => loadTheme(broken, element)).toThrow("missing token border");
    expect(written.size).toBe(0);
    expect(element.dataset).toEqual({});
  });
});
