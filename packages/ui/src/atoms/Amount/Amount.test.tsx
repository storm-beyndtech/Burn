import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Amount, type AmountProps } from "./Amount";

afterEach(cleanup);

const root = () => screen.getByTestId("amount");
const shown = (props: AmountProps) => {
  render(<Amount {...props} />);
  const text = root().textContent;
  cleanup();
  return text;
};

describe("Amount", () => {
  it("puts the point where the unit has it, and keeps every decimal", () => {
    expect(shown({ value: 918_524_820n, unit: "SOL" })).toBe("0.918524820 SOL");
    expect(shown({ value: 5_000n, unit: "SOL" })).toBe("0.000005000 SOL");
    expect(shown({ value: 5_000n, unit: "lamports" })).toBe("5,000 lamports");
    expect(shown({ value: 1n, unit: "ETH" })).toBe("0.000000000000000001 ETH");
    expect(shown({ value: 21_000n, unit: "wei" })).toBe("21,000 wei");
    expect(shown({ value: 123_450n, unit: "USD" })).toBe("$1,234.50");
    expect(shown({ value: 1_200n, unit: "credits" })).toBe("1,200 credits");
    expect(shown({ value: 0n, unit: "SOL" })).toBe("0.000000000 SOL");
  });

  it("takes a token's own decimals", () => {
    expect(shown({ value: 123_456_789n, unit: "token", decimals: 6 })).toBe("123.456789 tokens");
    expect(shown({ value: 7n, unit: "token" })).toBe("7 tokens");
  });

  it("is cut to read at a glance, never rounded, with the whole amount in its title", () => {
    const brief = (value: bigint, decimals = 9) =>
      shown({ value, unit: "token", decimals, symbol: "SOL", brief: true });
    expect(brief(68_029_945_678n)).toBe("68.02… SOL");
    expect(brief(2_500_000_000n)).toBe("2.5 SOL");
    expect(brief(120_000n)).toBe("0.00012 SOL");
    expect(brief(3_000_000_000n)).toBe("3 SOL");
    expect(brief(1_204_500_000_000n)).toBe("1,204… SOL");
    expect(brief(1n)).toBe("0.000000001 SOL");

    render(<Amount value={68_029_945_678n} unit="token" decimals={9} symbol="SOL" brief />);
    expect(root()).toHaveAttribute("title", "68.029945678 SOL");
  });

  it("loses nothing of an amount too large for a number", () => {
    const value = 123_456_789_012_345_678_901_234_567n;
    expect(shown({ value, unit: "SOL" })).toBe("123,456,789,012,345,678.901234567 SOL");
    expect(shown({ value: String(value), unit: "SOL" })).toBe(shown({ value, unit: "SOL" }));
  });

  it("shows money out with a minus and its tone, and money in with a plus when signed", () => {
    const { rerender } = render(<Amount value={-1_000_000_000n} unit="SOL" />);
    expect(root()).toHaveTextContent("−1.000000000 SOL");
    expect(root()).toHaveAttribute("data-flow", "out");

    rerender(<Amount value={1_000_000_000n} unit="SOL" signed />);
    expect(root()).toHaveTextContent("+1.000000000 SOL");
    expect(root()).toHaveAttribute("data-flow", "in");

    rerender(<Amount value={1_000_000_000n} unit="SOL" />);
    expect(root()).toHaveTextContent("1.000000000 SOL");
    expect(root()).not.toHaveAttribute("data-flow");

    rerender(<Amount value={0n} unit="SOL" signed />);
    expect(root()).not.toHaveAttribute("data-flow");
  });

  it("says there is none, and never guesses at one it can't read exactly", () => {
    expect(shown({ value: "", unit: "SOL" })).toBe("no amount");
    for (const value of ["1.5", "ten", 1.5, Number.NaN, 2 ** 60])
      expect(shown({ value, unit: "SOL" })).toBe("unreadable amount");
  });
});
