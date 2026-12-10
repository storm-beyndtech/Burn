// BW-03-06: every colour a story paints comes from the theme it renders in. Each AllStates story
// renders in the browser, then in every built-in theme the spec reads the computed colours of
// every element on the page (portalled popovers included) and fails on any the theme lacks.
// Inside a `[data-theme-scope=<id>]` the colours must come from that theme instead (07-themes).
import { applyTheme, builtinThemes, type Theme } from "@burn/themes";
import { composeStories, type composeStory, setProjectAnnotations } from "@storybook/react-vite";
import { afterEach, describe, expect, it } from "vitest";
import * as preview from "../.storybook/preview";

setProjectAnnotations(preview.default);

type StoryModule = Parameters<typeof composeStories>[0];
type ComposedStories = Partial<Record<string, ReturnType<typeof composeStory>>>;

/** A story file's stories, composed with the workshop preview, by export name. */
const storiesOf = (module: StoryModule) => composeStories(module) as ComposedStories;

const storyFiles = import.meta.glob<StoryModule>(
  ["../../../packages/*/src/**/*.stories.tsx", "../src/**/*.stories.tsx"],
  { eager: true },
);

const sides = ["top", "right", "bottom", "left"] as const;

/** Has text of its own, so its `color` (and any text decoration) reaches the screen. */
const hasOwnText = (element: Element) =>
  [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
  );

/**
 * The colours an element actually paints, as `[property, computed value]`. A colour only counts
 * where it is drawn: `color` on an element with text of its own, a border side or outline with a
 * style and a width, a text decoration with a line, and `fill` and `stroke` on SVG.
 */
function paintedColours(element: Element, style: CSSStyleDeclaration): [string, string][] {
  const painted: [string, string][] = [["background-color", style.backgroundColor]];
  const drawn = (lineStyle: string, width: string) =>
    lineStyle !== "none" && lineStyle !== "hidden" && Number.parseFloat(width) > 0;
  for (const side of sides) {
    const at = (part: string) => style.getPropertyValue(`border-${side}-${part}`);
    if (drawn(at("style"), at("width"))) painted.push([`border-${side}-color`, at("color")]);
  }
  if (drawn(style.outlineStyle, style.outlineWidth)) {
    painted.push(["outline-color", style.outlineColor]);
  }
  if (hasOwnText(element)) {
    painted.push(["color", style.color]);
    if (style.textDecorationLine !== "none") {
      painted.push(["text-decoration-color", style.textDecorationColor]);
    }
  }
  if (element instanceof SVGElement) {
    painted.push(["fill", style.fill]);
    if (Number.parseFloat(style.strokeWidth) > 0) painted.push(["stroke", style.stroke]);
  }
  return painted;
}

/** Paints nothing, so it can't be off-theme. */
const unpainted = (value: string) =>
  value === "none" || value === "transparent" || /^rgba\(.*,\s*0\)$/.test(value);

/** The browser's computed form of each of a theme's colours, as `getComputedStyle` reports them. */
function computedPalette(theme: Theme): Set<string> {
  const probe = document.createElement("span");
  document.body.append(probe);
  const palette = new Set<string>();
  for (const value of Object.values(theme.colors)) {
    probe.style.color = value;
    palette.add(getComputedStyle(probe).color);
  }
  probe.remove();
  return palette;
}

const palettes = new Map(builtinThemes.map((theme) => [theme.id, computedPalette(theme)]));

/** A short path to an element for the failure message, e.g. `div[data-testid=tooltip] > kbd`. */
function describeElement(element: Element): string {
  const parts: string[] = [];
  for (
    let node: Element | null = element;
    node && node !== document.body;
    node = node.parentElement
  ) {
    const id = node.getAttribute("data-testid");
    parts.unshift(id ? `${node.localName}[data-testid=${id}]` : node.localName);
    if (id) break;
  }
  return parts.join(" > ");
}

/**
 * Every painted colour under `root` that the theme in scope lacks, as readable lines. The theme in
 * scope is `themeId`, or the nearest `[data-theme-scope]` above an element.
 */
function offThemeColours(root: Element, themeId: string): string[] {
  const problems: string[] = [];
  for (const element of [root, ...root.querySelectorAll("*")]) {
    if (element.localName === "style" || element.localName === "script") continue;
    const scope = element.closest<HTMLElement>("[data-theme-scope]")?.dataset.themeScope ?? themeId;
    const palette = palettes.get(scope);
    if (!palette) {
      problems.push(`${describeElement(element)}: no built-in theme "${scope}" to scope to`);
      continue;
    }
    for (const [property, value] of paintedColours(element, getComputedStyle(element))) {
      if (!unpainted(value) && !palette.has(value)) {
        problems.push(`${describeElement(element)}: ${property} ${value} is not in ${scope}`);
      }
    }
  }
  return [...new Set(problems)];
}

const nextFrame = () => new Promise(requestAnimationFrame);

// The page is left as it is: Storybook unmounts the previous story itself when the next one runs,
// portals included, and would fail on nodes removed behind its back.
afterEach(() => {
  const initial = builtinThemes[0];
  if (initial) applyTheme(initial, document.documentElement);
});

describe("theme coverage", () => {
  it("catches a colour planted outside the theme", () => {
    const planted = document.createElement("span");
    planted.dataset.testid = "planted";
    planted.textContent = "planted";
    planted.style.color = "#123456";
    document.body.append(planted);

    try {
      for (const theme of builtinThemes) {
        applyTheme(theme, document.documentElement);
        expect(offThemeColours(document.body, theme.id)).toContain(
          `span[data-testid=planted]: color rgb(18, 52, 86) is not in ${theme.id}`,
        );
      }
    } finally {
      planted.remove();
    }
  });

  const withAllStates = Object.entries(storyFiles).filter(
    ([, module]) => storiesOf(module).AllStates !== undefined,
  );

  it("finds AllStates stories to check", () => {
    expect(withAllStates.length).toBeGreaterThan(0);
  });

  it.each(withAllStates)("%s paints only theme colours", async (_file, module) => {
    const { AllStates } = storiesOf(module);
    if (!AllStates) throw new Error("no AllStates story");
    const canvasElement = document.createElement("div");
    document.body.append(canvasElement);
    await AllStates.run({ canvasElement });

    const problems: string[] = [];
    for (const theme of builtinThemes) {
      applyTheme(theme, document.documentElement);
      await nextFrame();
      problems.push(
        ...offThemeColours(document.body, theme.id).map((line) => `${theme.id}: ${line}`),
      );
    }
    expect(problems).toEqual([]);
  });
});
