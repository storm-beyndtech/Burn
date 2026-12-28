import "@testing-library/jest-dom/vitest";
import { act, cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActivityBarItem, type ActivityBarItemProps, VIEW_DRAG } from "./ActivityBarItem";

afterEach(cleanup);

const setup = (props: Partial<ActivityBarItemProps> = {}) =>
  render(<ActivityBarItem viewId="map" icon="map" label="map" place="behind" {...props} />);
const item = () => screen.getByTestId("activity-bar-item");

describe("ActivityBarItem", () => {
  it("is a button named by its view, and calls back on click", () => {
    const onClick = vi.fn();
    setup({ onClick });
    fireEvent.click(screen.getByRole("button", { name: "map" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByTestId("icon")).toHaveAttribute("data-icon", "map");
  });

  it("says where its view is", () => {
    const { rerender } = setup({ place: "shown" });
    expect(item()).toHaveAttribute("aria-pressed", "true");
    rerender(<ActivityBarItem viewId="map" icon="map" label="map" place="behind" />);
    expect(item()).toHaveAttribute("aria-pressed", "false");
    expect(item()).toHaveAccessibleName("map");
    rerender(<ActivityBarItem viewId="map" icon="map" label="map" place="hidden" />);
    expect(item()).toHaveAccessibleName("map, hidden");
  });

  it("marks the one in use, whatever else is on screen", () => {
    const { rerender } = setup({ place: "shown" });
    expect(item()).not.toHaveAttribute("aria-current");
    rerender(<ActivityBarItem viewId="map" icon="map" label="map" place="shown" active />);
    expect(item()).toHaveAttribute("aria-current", "true");
  });

  it("shows its name and keys on focus", () => {
    setup({ kbd: ["Ctrl", "B"] });
    act(() => item().focus());
    expect(screen.getByRole("tooltip")).toHaveTextContent("map");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Ctrl");
  });

  it("carries its view when dragged, and stays put along the bottom", () => {
    const { rerender } = setup();
    const setData = vi.fn();
    const drag = createEvent.dragStart(item(), { dataTransfer: { setData } });
    fireEvent(item(), drag);
    expect(setData).toHaveBeenCalledWith(VIEW_DRAG, "map");
    rerender(<ActivityBarItem viewId="map" icon="map" label="map" place="shown" bar="bottom" />);
    expect(item()).toHaveAttribute("draggable", "false");
    expect(item()).toHaveAttribute("data-bar", "bottom");
  });
});
