import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { glyphFor, iconNames, iconSets } from "../src";

describe("icon registry", () => {
  it("names each role once, in kebab-case", () => {
    expect(new Set(iconNames).size).toBe(iconNames.length);
    for (const name of iconNames) expect(name).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
  });

  it.each(Object.keys(iconSets))("gives every IconName a glyph in the %s set", (set) => {
    const glyphs = iconSets[set as keyof typeof iconSets];
    expect(Object.keys(glyphs).sort()).toEqual([...iconNames].sort());
  });

  it.each([...iconNames])("draws %s at stroke 1.5, in currentColor, hidden", (name) => {
    const svg = renderToStaticMarkup(createElement(glyphFor(name), { size: 16 }));
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain('width="16"');
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('aria-hidden="true"');
    // absoluteStrokeWidth keeps 1.5px at any size: 1.5 * 24 / 16.
    expect(svg).toContain('stroke-width="2.25"');
  });

  it.each(["explorer", "map", "graph", "proof", "campaign", "agent", "timeline"] as const)(
    "draws the view %s itself, with a solid part a parent can colour",
    (name) => {
      expect(iconSets.burn[name]).not.toBe(iconSets.lucide[name]);
      const svg = renderToStaticMarkup(createElement(glyphFor(name), { size: 24 }));
      // Something in it can be moved by a parent (BW-07-29).
      expect(svg).toMatch(/data-part="[a-z]+"/);
      expect(svg.match(/(?:fill|stroke):var\(--icon-mark, currentColor\)/g)).not.toBeNull();
    },
  );

  it("refuses a name that is not a role", () => {
    // @ts-expect-error "folder-tree" is a glyph, not a role: an unknown name is a type error.
    expect(() => glyphFor("folder-tree")).toThrow();
  });
});
