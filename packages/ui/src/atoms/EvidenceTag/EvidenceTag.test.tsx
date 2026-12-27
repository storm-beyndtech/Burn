import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EvidenceTag } from "./EvidenceTag";

afterEach(cleanup);

const root = () => screen.getByTestId("evidence-tag");

describe("EvidenceTag", () => {
  it.each([
    ["observed", "Observed"],
    ["derived", "Derived"],
    ["hypothesis", "Hypothesis"],
  ] as const)("says %s in its word, which is read out where only the mark shows", (kind, word) => {
    const { rerender } = render(<EvidenceTag kind={kind} />);
    expect(root()).toHaveTextContent(new RegExp(`^${word}$`));
    expect(root()).toHaveAttribute("data-kind", kind);
    expect(screen.queryByTestId("visually-hidden")).toBeNull();

    rerender(<EvidenceTag kind={kind} compact />);
    expect(screen.getByTestId("visually-hidden")).toHaveTextContent(word);
    expect(root().querySelector("[aria-hidden]")).toBeInTheDocument();
  });
});
