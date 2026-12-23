import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { relative, Timestamp } from "./Timestamp";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const AT = "2026-08-24T21:43:42Z";
const stamp = () => screen.getByTestId("timestamp");

describe("Timestamp", () => {
  describe("value", () => {
    it("reads an ISO time", () => {
      render(<Timestamp value={AT} />);

      expect(stamp()).toHaveTextContent("2026-08-24 21:43:42 UTC");
      expect(stamp()).toHaveAttribute("datetime", "2026-08-24T21:43:42.000Z");
    });

    it("reads milliseconds since the epoch", () => {
      render(<Timestamp value={Date.parse(AT)} />);

      expect(stamp()).toHaveTextContent("2026-08-24 21:43:42 UTC");
    });

    it.each(["", "not a time"])("shows %j as undated, never a guess", (value) => {
      render(<Timestamp value={value} />);

      expect(stamp()).toHaveTextContent("undated");
      expect(stamp()).toHaveAttribute("data-empty");
    });
  });

  describe("format", () => {
    it("is abs by default", () => {
      render(<Timestamp value={AT} />);

      expect(stamp()).toHaveTextContent("2026-08-24 21:43:42");
    });

    it("clock drops the year, as the replay's read-out does", () => {
      render(<Timestamp value={AT} format="clock" />);

      expect(stamp()).toHaveTextContent("08-24 21:43:42 UTC");
    });

    it("rel counts from now", () => {
      vi.useFakeTimers();
      vi.setSystemTime(Date.parse(AT) + 3 * 3600 * 1000 + 5000);
      render(<Timestamp value={AT} format="rel" />);

      expect(stamp()).toHaveTextContent("3h ago");
    });

    it.each([
      [30_000, "30s ago"],
      [5 * 60_000, "5m ago"],
      [2 * 86_400_000, "2d ago"],
      [-5 * 60_000, "in 5m"],
    ])("rel says %i ms as %s", (ago, text) => {
      expect(relative(0, ago)).toBe(text);
    });
  });

  describe("tz", () => {
    it("is UTC by default", () => {
      render(<Timestamp value={AT} />);

      expect(stamp()).toHaveTextContent(/UTC$/);
    });

    it("shows WAT an hour ahead, labelled", () => {
      render(<Timestamp value={AT} tz="WAT" />);

      expect(stamp()).toHaveTextContent("2026-08-24 22:43:42 WAT");
    });
  });

  it("is a time element whose title gives the UTC time", () => {
    render(<Timestamp value={AT} tz="WAT" format="clock" />);

    expect(stamp().tagName).toBe("TIME");
    expect(stamp()).toHaveAttribute("title", "2026-08-24 21:43:42 UTC");
  });
});
