import { describe, expect, it } from "vitest";
import { createOpenersRegistry, type OpenableItem } from "../src/registries/openers";

const note = (id: string): OpenableItem => ({ type: "file", id, title: id });
const openers = createOpenersRegistry([
  { canOpen: ({ type, id }) => type === "file" && id.endsWith(".md"), viewerId: "markdown" },
  { canOpen: ({ type }) => type === "file", viewerId: "code" },
]);

describe("openers registry", () => {
  it("gives an item the first opener that takes it", () => {
    expect(openers.viewerFor(note("a.md"))).toBe("markdown");
    expect(openers.viewerFor(note("a.csv"))).toBe("code");
    expect(openers.viewerFor({ type: "wallet", id: "w", title: "w" })).toBeUndefined();
  });

  it("takes an opener added later, until it is removed", () => {
    const registry = createOpenersRegistry();
    const wallet = { type: "wallet", id: "w", title: "w" };
    const remove = registry.register({ canOpen: ({ type }) => type === "wallet", viewerId: "w" });
    expect(registry.viewerFor(wallet)).toBe("w");
    remove();
    expect(registry.viewerFor(wallet)).toBeUndefined();
  });
});
