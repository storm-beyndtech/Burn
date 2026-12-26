import { describe, expect, it } from "vitest";
import { type Viewer, type ViewerItem, viewerOpeners, viewers } from "../src";

const viewer = (id: string, canOpen: Viewer["canOpen"]): Viewer => ({
  id,
  title: id,
  icon: "info",
  canOpen,
  component: () => null,
});
const file = (id: string): ViewerItem => ({ type: "file", id, title: id });

describe("viewers registry", () => {
  it("gives the shell an opener a viewer, in the same order", () => {
    const openers = viewerOpeners([
      viewer("json", ({ id }) => id.endsWith(".json")),
      viewer("code", ({ type }) => type === "file"),
    ]);
    const first = (item: ViewerItem) => openers.find((opener) => opener.canOpen(item))?.viewerId;

    expect(first(file("a.json"))).toBe("json");
    expect(first(file("a.py"))).toBe("code");
    expect(first({ type: "wallet", id: "w", title: "w" })).toBeUndefined();
  });

  it("has no two viewers with one id, since a saved layout names them by it", () => {
    const ids = viewers.map(({ id }) => id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(viewerOpeners().map(({ viewerId }) => viewerId)).toEqual(ids);
  });

  it("opens a receipt, a picture and a PDF as what they are, and any other file as text", () => {
    const first = (item: ViewerItem) =>
      viewerOpeners().find((opener) => opener.canOpen(item))?.viewerId;
    const digest = "2".repeat(64);

    expect(first(file(`receipts/${digest}.json`))).toBe("receipt");
    expect(first(file(`receipts/${digest}.response.json`))).toBe("code");
    expect(first(file("evidence/screen.png"))).toBe("image");
    expect(first(file("report.pdf"))).toBe("pdf");
    expect(first(file("data/raw/page-1.json.gz"))).toBe("code");
  });
});
