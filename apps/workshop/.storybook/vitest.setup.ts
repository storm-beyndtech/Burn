import { afterEach, expect } from "vitest";
import { page } from "vitest/browser";

type StoryContext = {
  story?: { tags: readonly string[]; parameters: { hover?: string } };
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
  }
  await expect.element(page.elementLocator(root)).toMatchScreenshot();
});
