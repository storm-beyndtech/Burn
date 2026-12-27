import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type FlowFigure, type FlowParty, FlowSection } from "./FlowSection";

afterEach(cleanup);

const sol = (units: bigint) => ({ units, decimals: 9, symbol: "SOL" });
const received: FlowFigure = {
  label: "Received",
  flow: "in",
  total: sol(68_029_945_678n),
  detail: "12 transfers",
  share: 1,
};
const sent: FlowFigure = {
  label: "Sent",
  flow: "out",
  total: sol(2_500_000_000n),
  detail: "1 transfer",
  share: 0.04,
};
const parties: FlowParty[] = [
  {
    id: "a",
    name: "WAL-002",
    job: { label: "Money in", token: "jobMoneyIn" },
    total: sol(68_000_000_000n),
    transfers: 11,
  },
  { id: "b", name: "WAL-003", total: null, transfers: 1 },
];
const none = () => {};
const rows = () => screen.queryAllByTestId("flow-party");

describe("FlowSection", () => {
  it("sets what came in beside what went out, and compares them", () => {
    render(<FlowSection figures={[received, sent]} lists={[]} onOpen={none} />);
    const [first, second] = screen.getAllByTestId("flow-figure");

    expect(first).toHaveTextContent("Received68.02… SOL12 transfers");
    expect(second).toHaveTextContent("Sent2.5 SOL1 transfer");
    expect(first?.querySelector("[style]")).not.toBeNull();
  });

  it("draws no bar without two to compare, and doesn't invent a total", () => {
    render(<FlowSection figures={[{ ...received, total: null }]} lists={[]} onOpen={none} />);

    expect(screen.getByTestId("flow-figure").querySelector("[style]")).toBeNull();
    expect(screen.getByTestId("flow-figure")).toHaveTextContent("Not certain");
    cleanup();

    const apart = [received, sent].map((figure) => ({ ...figure, share: null }));
    render(<FlowSection figures={apart} lists={[]} onOpen={none} />);
    for (const figure of screen.getAllByTestId("flow-figure"))
      expect(figure.querySelector("[style]")).toBeNull();
  });

  it("lists the parties of each way, with a job in words and a count above one", () => {
    render(
      <FlowSection
        figures={[]}
        lists={[
          { title: "From", parties },
          { title: "To", parties: [] },
        ]}
        onOpen={none}
      />,
    );

    expect(screen.getAllByTestId("flow-list")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent("From2");
    expect(rows().map((row) => row.textContent)).toEqual([
      "WAL-002, Money in, 11×68 SOL",
      "WAL-003",
    ]);
  });

  it("opens a party, and says which is pointed at or focused", () => {
    const onOpen = vi.fn();
    const onPoint = vi.fn();
    render(
      <FlowSection
        figures={[]}
        lists={[{ title: "From", parties }]}
        onOpen={onOpen}
        onPoint={onPoint}
      />,
    );
    const row = rows()[1] as HTMLElement;
    fireEvent.pointerEnter(row);
    fireEvent.pointerLeave(row);
    fireEvent.focus(row);
    fireEvent.blur(row);
    fireEvent.click(row);

    expect(onPoint.mock.calls).toEqual([[parties[1]], [null], [parties[1]], [null]]);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(parties[1]);
  });

  it("lists a few of many, more when asked, and collapses", () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ id: `${index}`, name: `W-${index}` }));
    render(<FlowSection figures={[]} lists={[{ title: "To", parties: many }]} onOpen={none} />);
    expect(rows()).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Show 7 more" }));
    expect(rows()).toHaveLength(12);

    const list = screen.getByTestId("flow-list");
    fireEvent.click(within(list).getByRole("button", { name: /^To/ }));
    expect(within(list).queryByRole("list")).toBeNull();
  });
});
