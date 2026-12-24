import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EvidenceTag } from "./EvidenceTag";

afterEach(cleanup);

const root = () => screen.getByTestId("evidence-tag");

describe("EvidenceTag", () => {
  it.each([
    ["observed", "O", "Observed"],
    ["derived", "D", "Derived"],
    ["hypothesis", "H", "Hypothesis"],
  ] as const)(
    "says %s in its word, or its letter, never the colour alone",
    (kind, letter, word) => {
      const { rerender } = render(<EvidenceTag kind={kind} />);
      expect(root()).toHaveTextContent(new RegExp(`^${word}$`));
      expect(root()).toHaveAttribute("data-kind", kind);
      expect(screen.queryByTestId("visually-hidden")).toBeNull();

      rerender(<EvidenceTag kind={kind} compact />);
      expect(screen.getByTestId("visually-hidden")).toHaveTextContent(word);
      expect(screen.getByText(letter)).toHaveAttribute("aria-hidden", "true");
    },
  );
});
