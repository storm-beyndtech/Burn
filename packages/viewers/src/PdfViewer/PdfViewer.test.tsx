// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isPdfFile, PdfTab, PdfViewer } from "./PdfViewer";

beforeAll(() => {
  URL.createObjectURL = vi.fn(() => "about:blank#made");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const tab = (bytes: string) =>
  render(
    <PdfTab
      item={{ type: "file", id: "report.pdf", title: "report.pdf" }}
      index={null}
      read={async () => new TextEncoder().encode(bytes)}
      onOpen={() => {}}
    />,
  );

describe("PdfViewer", () => {
  it("gives the document to the browser's own reader, under its name", () => {
    render(<PdfViewer src="about:blank#a" title="report.pdf" />);
    expect(screen.getByTitle("report.pdf")).toHaveAttribute("src", "about:blank#a");
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("report.pdf");
  });

  it("holds the place while it loads, and says why it couldn't be read", () => {
    const { rerender } = render(<PdfViewer src={null} title="report.pdf" loading />);
    expect(screen.queryByTestId("pdf-page")).toBeNull();
    rerender(<PdfViewer src={null} title="report.pdf" error="404" onRetry={() => {}} />);
    expect(screen.getByText("404")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("says so where the browser has no reader", () => {
    render(<PdfViewer src="about:blank" title="report.pdf" supported={false} />);
    expect(screen.getByText("This browser can't show a PDF inside a page")).toBeInTheDocument();
    expect(screen.queryByTestId("pdf-page")).toBeNull();
  });
});

describe("PdfTab", () => {
  it("opens a PDF as one", async () => {
    tab("%PDF-1.7 made up");
    expect(await screen.findByTestId("pdf-page")).toBeInTheDocument();
    const [blob] = vi.mocked(URL.createObjectURL).mock.calls.at(-1) as [Blob];
    expect(blob.type).toBe("application/pdf");
    expect([isPdfFile("a.PDF"), isPdfFile("pdf.txt")]).toEqual([true, false]);
  });

  it("opens nothing that only calls itself one", async () => {
    tab("<html><script>1</script></html>");
    expect(await screen.findByText("It isn't a PDF.")).toBeInTheDocument();
    expect(screen.queryByTestId("pdf-page")).toBeNull();
  });
});
