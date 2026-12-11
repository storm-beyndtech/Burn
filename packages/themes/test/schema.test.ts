import { colors } from "@burn/tokens";
import { describe, expect, it } from "vitest";
import { colorTokens, parseTheme, ThemeError, tokenName } from "../src/schema";

// A complete theme: the `:root` defaults (Burn Dark) under their 04 names.
const valid = () => ({
  id: "burn-dark",
  name: "Burn Dark",
  polarity: "dark",
  colors: Object.fromEntries(Object.entries(colors).map(([key, value]) => [tokenName(key), value])),
  credits: null,
});

const problems = (input: unknown) => {
  try {
    parseTheme(input);
  } catch (error) {
    if (error instanceof ThemeError) return error.problems;
    throw error;
  }
  throw new Error("the theme parsed");
};

describe("theme schema", () => {
  it("names tokens as 04 writes them", () => {
    expect(tokenName("surface0")).toBe("surface-0");
    expect(tokenName("selectionBgInactive")).toBe("selection-bg-inactive");
    expect(tokenName("vizSeq9")).toBe("viz-seq-9");
    expect(colorTokens).toHaveLength(Object.keys(colors).length);
  });

  it("accepts a theme that sets every colour token", () => {
    expect(parseTheme(valid()).colors["surface-0"]).toBe(colors.surface0);
  });

  it("names a missing token", () => {
    const theme = valid();
    delete (theme.colors as Record<string, string>)["focus-ring"];
    expect(problems(theme)).toEqual(["missing token focus-ring"]);
  });

  it("names every missing token at once", () => {
    const theme = valid();
    delete (theme.colors as Record<string, string>).text;
    delete (theme.colors as Record<string, string>).ember;
    expect(problems(theme)).toEqual(["missing token text", "missing token ember"]);
  });

  it("refuses a token 04 does not have", () => {
    const theme = valid();
    (theme.colors as Record<string, string>)["surface-9"] = "#000000";
    expect(problems(theme)).toEqual(["unknown token surface-9"]);
  });

  it("refuses a value that is not a hex colour", () => {
    const theme = valid();
    (theme.colors as Record<string, string>).accent = "orange";
    expect(problems(theme)).toEqual(["accent must be a hex colour"]);
  });

  it("checks the fields around the colours", () => {
    expect(problems({ ...valid(), polarity: "dim" })[0]).toMatch(/^polarity: /);
    expect(problems({ ...valid(), id: "Burn Dark" })).toEqual(["id: id must be kebab-case"]);
    const { credits: _credits, ...withoutCredits } = valid();
    expect(problems(withoutCredits)[0]).toMatch(/^credits: /);
  });
});
