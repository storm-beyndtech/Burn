// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Column, DataTable, type DataTableProps } from "./DataTable";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

type Row = { line: number; name: string; amount: number };
const columns: Column<Row>[] = [
  { key: "name", title: "name", width: 8, cell: ({ name }) => name },
  {
    key: "amount",
    title: "amount",
    align: "end",
    width: 10,
    cell: ({ amount }) => amount,
    compare: (a, b) => a.amount - b.amount,
  },
];
const rows = Array.from(
  { length: 10_000 },
  (_, n): Row => ({ line: n + 2, name: `row ${n}`, amount: (n * 7) % 10_000 }),
);
const lineOf = ({ line }: Row) => line;
const view = (props: Partial<DataTableProps<Row>> = {}) => (
  <DataTable label="transfers" columns={columns} rows={rows} number={lineOf} {...props} />
);
const names = () => screen.getAllByRole("rowheader").map(({ textContent }) => textContent);

describe("DataTable", () => {
  it("draws only the rows in view, and says how many there are", () => {
    render(view());
    expect(screen.getByRole("table", { name: "transfers" })).toHaveAttribute(
      "aria-rowcount",
      "10001",
    );
    expect(screen.getAllByRole("row").length).toBeLessThan(80);
    expect(names()[0]).toBe("2");

    const region = screen.getByRole("region", { name: "transfers" });
    region.scrollTop = 5_000 * 22;
    fireEvent.scroll(region);
    expect(names()).toContain("5002");
    expect(names()).not.toContain("2");
  });

  it("sorts only by a column that can be compared, and a row keeps its number", () => {
    render(view({ rows: rows.slice(0, 5) }));
    expect(screen.queryByRole("button", { name: "name" })).toBeNull();
    const sort = screen.getByRole("button", { name: "amount" });
    fireEvent.click(sort);
    fireEvent.click(sort);
    expect(screen.getAllByRole("columnheader")[2]).toHaveAttribute("aria-sort", "descending");
    expect(names()).toEqual(["6", "5", "4", "3", "2"]);
    fireEvent.click(sort);
    expect(names()).toEqual(["2", "3", "4", "5", "6"]);
  });

  it("goes to the row asked for and marks it", () => {
    render(view({ place: { number: 5_002 } }));
    fireEvent.scroll(screen.getByRole("region"));
    expect(document.querySelector("tr[data-place]")).toHaveTextContent("5002");
  });

  it("aligns a column's header with its values, and needs no numbers", () => {
    const { number: _, ...props } = view().props as DataTableProps<Row>;
    render(<DataTable {...props} />);
    expect(screen.queryByRole("rowheader")).toBeNull();
    expect(document.querySelectorAll('[data-align="end"]').length).toBe(
      document.querySelectorAll("tr").length,
    );
  });
});
