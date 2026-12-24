import { applyTheme, builtinThemes, defaultThemes } from "@burn/themes";
import { afterEach, expect } from "vitest";
import { page } from "vitest/browser";

type StoryContext = {
  story?: { tags: readonly string[]; parameters: { hover?: string; opens?: string } };
};

// Stories tagged `snapshot` that pass their play function and a11y check are compared with
// their committed baseline (ADR-008, 13-contributing). The capture is the story root that
// preview.tsx wraps every story in, so the 0.1% allowance is measured against the story.
afterEach(async (context) => {
  const { story } = context as typeof context & StoryContext;
  if (context.task.result?.state === "fail" || !story?.tags.includes("snapshot")) return;
  const root = document.querySelector<HTMLElement>("[data-story-root]");
  if (!root) throw new Error("Story root missing: preview.tsx must wrap every story.");
  const { width, height } = root.getBoundingClientRect();
  if (!width || !height) {
    throw new Error("A `snapshot` story must render something visible; this one has no size.");
  }
  // `parameters.hover` names an element to hover with a real pointer before the capture,
  // since CSS :hover cannot be set from a story. In the workshop UI, hover it by hand.
  const hover = story.parameters.hover;
  if (hover) {
    // Some parts (Radix scrollbars) mount only after measuring, so wait for the target.
    await expect
      .poll(() => root.querySelector(hover), {
        timeout: 2000,
        message: `parameters.hover matched nothing: ${hover}`,
      })
      .not.toBeNull();
    await page.elementLocator(root.querySelector(hover) as HTMLElement).hover();
    // `parameters.opens` names what the hover opens after its delay, a tooltip say: without the
    // wait, the capture has it on one machine and not on another.
    const { opens } = story.parameters;
    if (opens) {
      await expect
        .poll(() => document.querySelector(opens), {
          timeout: 5000,
          message: `parameters.opens matched nothing: ${opens}`,
        })
        .not.toBeNull();
    }
  }
  await expect.element(page.elementLocator(root)).toMatchScreenshot();

  // Then once in every other built-in theme (07-themes), named <story>-<theme>. Only the colour
  // variables change, so the story keeps its state and the pointer stays where it was.
  const name = context.task.name.replace(/[^a-z0-9]/gi, "-");
  try {
    for (const theme of builtinThemes) {
      if (theme.id === defaultThemes.dark) continue;
      applyTheme(theme, document.documentElement);
      await new Promise(requestAnimationFrame);
      await expect.element(page.elementLocator(root)).toMatchScreenshot(`${name}-${theme.id}`);
    }
  } finally {
    const initial = builtinThemes.find((theme) => theme.id === defaultThemes.dark);
    if (initial) applyTheme(initial, document.documentElement);
    // The pointer stays where a hover left it, and the next story (in this file or the next)
    // would be captured hovered. Park it in the page's top-left corner, the stories' padding.
    if (hover) {
      await page.elementLocator(document.documentElement).hover({ position: { x: 0, y: 0 } });
    }
  }
});
