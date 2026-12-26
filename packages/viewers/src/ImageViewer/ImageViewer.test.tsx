// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { TooltipProvider } from "@burn/ui";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ImageTab, ImageViewer, type ImageViewerProps, isImageFile } from "./ImageViewer";

beforeAll(() => {
  // jsdom has neither: the scroll area measures with one, and a file is drawn from the other.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  URL.createObjectURL = vi.fn(() => "blob:made");
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

const setup = (props: Partial<ImageViewerProps> = {}) =>
  render(
    <TooltipProvider>
      <ImageViewer src="blob:a" alt="evidence/screen.png" {...props} />
    </TooltipProvider>,
  );
const picture = () => screen.getByRole("img", { name: "evidence/screen.png" });
const load = (width: number, height: number) => {
  Object.defineProperties(picture(), {
    naturalWidth: { value: width },
    naturalHeight: { value: height },
  });
  fireEvent.load(picture());
};

describe("ImageViewer", () => {
  it("shows the whole picture, then larger, smaller, and whole again", () => {
    setup();
    load(800, 600);
    expect(screen.getByText("800 × 600")).toBeInTheDocument();
    expect(picture()).not.toHaveAttribute("width");

    fireEvent.click(screen.getByRole("button", { name: "Larger" }));
    expect(picture()).toHaveAttribute("width", "1200");
    fireEvent.click(screen.getByRole("button", { name: "Smaller" }));
    expect(picture()).toHaveAttribute("width", "800");
    fireEvent.click(screen.getByRole("button", { name: "Fit" }));
    expect(picture()).not.toHaveAttribute("width");
  });

  it("says why it couldn't be read, and tries again only when that can help", () => {
    const onRetry = vi.fn();
    const { unmount } = setup({ src: null, error: "404", onRetry });
    expect(screen.getByText("404")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
    unmount();

    setup();
    fireEvent.error(picture());
    expect(screen.getByText("It isn't a picture.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("holds the place while it loads", () => {
    setup({ src: null, loading: true });
    expect(screen.queryByRole("img", { name: "evidence/screen.png" })).toBeNull();
    expect(screen.queryByRole("toolbar")).toBeNull();
  });
});

describe("ImageTab", () => {
  it("draws the file's own bytes, as the kind its name says, and lets go of them after", async () => {
    const { unmount } = render(
      <TooltipProvider>
        <ImageTab
          item={{ type: "file", id: "evidence/screen.png", title: "screen.png" }}
          index={null}
          read={async () => new Uint8Array([1, 2, 3])}
          onOpen={() => {}}
        />
      </TooltipProvider>,
    );
    await screen.findByRole("img", { name: "evidence/screen.png" });
    const [blob] = vi.mocked(URL.createObjectURL).mock.calls.at(-1) as [Blob];
    expect([blob.type, blob.size]).toEqual(["image/png", 3]);
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:made");
  });

  it("knows a picture by its ending", () => {
    expect(["a.PNG", "b.svg", "c.jpeg"].every(isImageFile)).toBe(true);
    expect(["a.pdf", "png", "x.constructor"].some(isImageFile)).toBe(false);
  });
});
