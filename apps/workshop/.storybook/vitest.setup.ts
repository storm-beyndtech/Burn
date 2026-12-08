import { afterEach, expect } from "vitest";
import { page } from "vitest/browser";

type StoryContext = { story?: { tags: readonly string[] } };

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
  await expect.element(page.elementLocator(root)).toMatchScreenshot();
});
