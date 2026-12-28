import type { ViewPlace } from "@burn/ui";
import type { ViewEntry, ViewsRegistry } from "../registries/views";
import {
  type Dock,
  type DockGroup,
  type DockPanel,
  type DropPosition,
  type EdgePosition,
  edgeOf,
  groupShown,
  inGrid,
  mainGroup,
  type SavedDock,
} from "./dock";
import { type Envelope, forgetEnvelope, readEnvelope, SCHEMA, writeEnvelope } from "./envelope";
import { dockPanel, floatPanel, type Origin, originOf } from "./float";
import { hideView, type Parked, placeOf, showView } from "./hide-show";
import { fillWith, leaveFull } from "./maximise";
import { popOut } from "./popout";

export interface LayoutState {
  /** Where each view is, by id. */
  places: Readonly<Record<string, ViewPlace>>;
  /** The view in use. A file is of the file list; the right side leaves it as it was. */
  active: string | undefined;
  /** One group has the whole window. */
  full: boolean;
  /** Every group of the grid is put away. */
  bare: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

export type Direction = "left" | "right" | "up" | "down";

/** What the Workspace gives the layout when dockview is ready. */
export interface LayoutHost {
  dock: Dock;
  views: ViewsRegistry;
  /** Under what the case's layout is kept; without it nothing is. */
  name: string | undefined;
  /** How tall a group under the main one opens. */
  below: number;
  /** How tall it is once it is expanded. */
  tall: number;
  /** Fills an empty dock with the first layout a case gets. */
  arrange(): void;
  /** Puts a kept layout in place of the one there is, with the files opened since. */
  restore(saved: SavedDock): void;
  /** Something is registered that draws this kind of tab. */
  draws(component: string): boolean;
  /** The class of a separate window's page. */
  windowClass: string;
  /** dockview's own neighbour of a group. */
  beside(group: DockGroup, direction: Direction): DockGroup | undefined;
  /** The right side has something to show. */
  detail(): boolean;
  /** The one-group arrangement of a phone is on: what is done there isn't kept. */
  mobile(): boolean;
  /** The whole tree was replaced: the right side has to be put right again. */
  replaced(): void;
}

/**
 * Everything that can be done to the layout, in one place: the bar, the tabs' menu, the buttons and
 * the keys all call this. It outlives the dock, which comes and goes with the case.
 */
export interface Layout {
  getState(): LayoutState;
  subscribe(listener: () => void): () => void;
  attach(host: LayoutHost): () => void;
  /** The dock changed by a hand or by another part: read it again, and keep it. */
  changed(): void;
  /** Call before a change made by hand, so it can be undone. */
  record(): void;
  show(id: string): void;
  hide(id: string): void;
  toggle(id: string): void;
  /** Closes the tab in use: a view is put away, a file is closed. */
  close(): void;
  /**
   * A click in the bar: a view alone in its group goes if it is the one in use, or stands at the
   * left, where nothing else closes it. Any other comes into use.
   */
  press(id: string): void;
  /** Puts a view where it was dropped. */
  drop(id: string, group: DockGroup | undefined, position: DropPosition, index?: number): void;
  split(id: string | undefined, side: "right" | "down"): void;
  move(direction: Direction): void;
  toggleFull(id?: string): void;
  toggleFloat(id?: string): void;
  popOut(id?: string): void;
  /** The group under the main one opens to its full height, or goes back to a strip. */
  stretch(): void;
  undo(): void;
  redo(): void;
  reset(): void;
}

const DEPTH = 20;
const SETTLE = 300;
const nothing: LayoutState = {
  places: {},
  active: undefined,
  full: false,
  bare: false,
  canUndo: false,
  canRedo: false,
};
const same = (a: LayoutState, b: LayoutState) => JSON.stringify(a) === JSON.stringify(b);

export function createLayout(): Layout {
  const listeners = new Set<() => void>();
  let state = nothing;
  let host: LayoutHost | undefined;
  let parked: readonly Parked[] = [];
  /** The sides a full screen hid. */
  let hid: readonly EdgePosition[] | undefined;
  /** The layout a case first gets, which a reset goes back to. */
  let first: Envelope | undefined;
  /** Where each view that floats, or has a window, was. */
  let lifted: Readonly<Record<string, Origin>> = {};
  /** The tabs looked at, the latest last. */
  let seen: string[] = [];
  let past: Envelope[] = [];
  let future: Envelope[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const entries = (on: LayoutHost) => on.views.list();
  const snapshot = (on: LayoutHost): Envelope => ({
    schema: SCHEMA,
    dockview: on.dock.toJSON() as SavedDock,
    hidden: parked,
    lifted,
  });
  const activeOf = (on: LayoutHost, places: LayoutState["places"]) => {
    const group = on.dock.activeGroup;
    for (const each of [
      group && groupShown(on.dock, group) ? group : undefined,
      mainGroup(on.dock),
    ]) {
      const id = each?.activePanel?.id;
      if (!id) continue;
      const view = on.views.get(id);
      if (view && view.defaultPlacement !== "right") return id;
      // A file is of what found it: the search while that is at the left, else the file list.
      const left = on.dock.groups.find((each) => edgeOf(each) === "left")?.activePanel?.id;
      if (!view && left && places[left] === "shown" && on.views.get(left)) return left;
      if (!view && on.views.get("explorer")) return "explorer";
      // What came with a selection: the view it was made in is still the one in use.
      if (state.active && places[state.active] === "shown") return state.active;
    }
    return undefined;
  };
  const read = (on: LayoutHost): LayoutState => {
    // While one group fills the window the others are only covered: they stay where they were.
    const places = hid
      ? state.places
      : Object.fromEntries(entries(on).map(({ id }) => [id, placeOf(on.dock, id)]));
    return {
      places,
      active: activeOf(on, places),
      full: hid !== undefined,
      bare: mainGroup(on.dock) === undefined,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
    };
  };
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    if (host?.name && !hid && !host.mobile()) writeEnvelope(host.name, snapshot(host));
  };
  const changed = () => {
    if (!host) return;
    const front = host.dock.activeGroup?.activePanel?.id;
    if (front && seen.at(-1) !== front) seen = [...seen.filter((id) => id !== front), front];
    // The last file list left the left side: no empty strip stays behind.
    const left = host.dock.groups.find((group) => edgeOf(group) === "left");
    if (left?.panels.length === 0 && !hid) host.dock.setEdgeGroupVisible("left", false);
    // Something else ended the full screen: the sides come back with the rest.
    if (hid && !host.dock.hasMaximizedGroup()) {
      const sides = hid;
      hid = undefined;
      leaveFull(host.dock, sides, host.detail());
    }
    const next = read(host);
    if (!same(state, next)) {
      state = next;
      for (const listener of [...listeners]) listener();
    }
    clearTimeout(timer);
    timer = setTimeout(save, SETTLE);
  };
  const endFull = (on: LayoutHost) => {
    if (!hid) return;
    const sides = hid;
    hid = undefined;
    leaveFull(on.dock, sides, on.detail());
  };
  const record = () => {
    if (!host || host.mobile()) return;
    past = [...past.slice(1 - DEPTH), snapshot(host)];
    future = [];
  };
  /** Does one thing to the layout, so that it can be undone. */
  const act = (run: (on: LayoutHost) => void) => {
    if (!host) return;
    endFull(host);
    record();
    run(host);
    changed();
  };
  /**
   * Takes a tab out of its group. What was looked at before it comes to the front there, and not
   * whichever tab stands next to it.
   */
  const leave = (panel: DockPanel, run: (on: LayoutHost) => void) =>
    act((on) => {
      const { group } = panel;
      run(on);
      if (panel.group === group || !on.dock.groups.includes(group)) return;
      const before = [...seen].reverse().find((id) => group.panels.some((each) => each.id === id));
      if (before) on.dock.getPanel(before)?.api.setActive();
      if (on.dock.getPanel(panel.id) === panel) panel.api.setActive();
    });
  const load = (on: LayoutHost, saved: Envelope) => {
    on.restore(saved.dockview);
    parked = saved.hidden;
    lifted = saved.lifted;
    on.replaced();
  };
  /**
   * What was kept can be shown: every tab has something to draw it. A view that came with a later
   * version isn't in it: it waits in the bar, and nobody's arrangement is lost for it.
   */
  const usable = (on: LayoutHost, { dockview }: Envelope) =>
    Object.values(dockview.panels).every(({ contentComponent }) =>
      on.draws(contentComponent ?? ""),
    );
  /**
   * The left side shows one of its own views at a time, and the bar goes between them: the one that
   * was there is put away. A view dragged there from elsewhere keeps its tab beside them.
   */
  const alone = (on: LayoutHost, panel: DockPanel | undefined) => {
    if (!panel || edgeOf(panel.group) !== "left") return;
    const others = panel.group.panels.filter((each) => each !== panel);
    const home = ({ id }: DockPanel) => on.views.get(id)?.defaultPlacement === "left";
    if (!home(panel) || !others.every(home)) return;
    for (const other of others) {
      const spot = { view: other.id, group: panel.group.id, index: 0 };
      parked = [...parked.filter(({ view }) => view !== other.id), spot];
      on.dock.removePanel(other);
    }
  };
  /** The tab something is done to: the one named, else the one in front of the group in use. */
  const target = (on: LayoutHost, id?: string): DockPanel | undefined => {
    if (id !== undefined) return on.dock.getPanel(id);
    const active = on.dock.activeGroup;
    const group = active && groupShown(on.dock, active) ? active : mainGroup(on.dock);
    return edgeOf(group as DockGroup) === "right" ? undefined : group?.activePanel;
  };
  const step = (from: Envelope[], to: Envelope[]) => {
    const saved = from.pop();
    if (!host || !saved || host.mobile()) return;
    endFull(host);
    to.push(snapshot(host));
    load(host, saved);
    changed();
  };

  const layout: Layout = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    attach(next) {
      host = next;
      past = [];
      future = [];
      lifted = {};
      hid = undefined;
      parked = [];
      next.arrange();
      first = snapshot(next);
      const saved = next.name === undefined ? undefined : readEnvelope(next.name);
      if (saved && usable(next, saved)) {
        try {
          load(next, saved);
        } catch {
          // Not a layout after all: the case opens as it did the first time.
          load(next, first);
        }
      }
      const flush = () => timer !== undefined && save();
      window.addEventListener("pagehide", flush);
      changed();
      return () => {
        window.removeEventListener("pagehide", flush);
        flush();
        if (host === next) host = undefined;
      };
    },
    changed,
    record,
    show(id) {
      const view = host?.views.get(id);
      if (!host || !view) return;
      if (placeOf(host.dock, id) !== "hidden" && !hid) {
        // Coming to the front changes no place: nothing to undo.
        host.dock.getPanel(id)?.api.setActive();
        changed();
        return;
      }
      act((on) => {
        const main = on.dock.groups.find(inGrid);
        const panel = on.dock.getPanel(id);
        if (on.mobile() && main && panel) {
          panel.api.moveTo({ group: main, position: "center" });
          return;
        }
        parked = showView(on.dock, view, parked, on.below);
        const opened = on.dock.getPanel(id);
        // A phone has no sides: what would stand at one joins the rest.
        if (on.mobile() && main && opened && edgeOf(opened.group))
          opened.api.moveTo({ group: main, position: "center" });
        else alone(on, opened);
      });
    },
    hide(id) {
      if (!host || host.mobile() || placeOf(host.dock, id) === "hidden") return;
      const panel = host.dock.getPanel(id);
      if (!panel) return;
      leave(panel, (on) => {
        const spot = hideView(on.dock, id);
        if (spot) parked = [...parked.filter(({ view }) => view !== id), spot];
      });
    },
    toggle(id) {
      if (state.places[id] === "shown") layout.hide(id);
      else layout.show(id);
    },
    close() {
      const panel = host && target(host);
      if (!panel) return;
      if (host?.views.get(panel.id)) layout.hide(panel.id);
      else act((on) => on.dock.removePanel(panel));
    },
    press(id) {
      const panel = host?.dock.getPanel(id);
      const goes = state.active === id || (panel && edgeOf(panel.group) === "left");
      if (!hid && goes && state.places[id] === "shown" && panel?.group.panels.length === 1)
        layout.hide(id);
      else layout.show(id);
    },
    drop(id, group, position, index) {
      act((on) => {
        const view = on.views.get(id);
        if (!view) return;
        if (placeOf(on.dock, id) === "hidden") parked = showView(on.dock, view, parked, on.below);
        const panel = on.dock.getPanel(id);
        const to = group ?? mainGroup(on.dock);
        if (!panel || !to || (to === panel.group && to.panels.length === 1)) return;
        panel.api.moveTo({ group: to, position, ...(index !== undefined && { index }) });
      });
    },
    split(id, side) {
      const panel = host && target(host, id);
      if (!panel || panel.group.panels.length < 2) return;
      leave(panel, (on) => {
        // A side is one column: what is split off it goes beside the main views.
        const main = mainGroup(on.dock);
        const [group, position] =
          edgeOf(panel.group) && main
            ? ([main, "left"] as const)
            : ([panel.group, side === "right" ? "right" : "bottom"] as const);
        panel.api.moveTo({ group, position });
      });
    },
    move(direction) {
      const panel = host && target(host);
      if (!panel) return;
      const next = host?.beside(panel.group, direction);
      if (!next && panel.group.panels.length < 2) return;
      const side = { left: "left", right: "right", up: "top", down: "bottom" } as const;
      leave(panel, () =>
        panel.api.moveTo(
          next
            ? { group: next, position: "center" }
            : { group: panel.group, position: side[direction] },
        ),
      );
    },
    toggleFull(id) {
      if (!host || host.mobile()) return;
      if (hid) endFull(host);
      else {
        const panel = target(host, id);
        if (!panel || !inGrid(panel.group)) return;
        const { places } = state;
        const sides = fillWith(host.dock, panel);
        hid = sides;
        state = { ...state, places };
      }
      changed();
    },
    toggleFloat(id) {
      const panel = host && target(host, id);
      if (!panel || host?.mobile()) return;
      const { type } = panel.group.api.location;
      leave(panel, (on) => {
        if (type === "floating" || type === "popout") {
          const placement: ViewEntry["defaultPlacement"] =
            on.views.get(panel.id)?.defaultPlacement ?? "centre";
          dockPanel(on.dock, panel, lifted[panel.id], placement);
        } else {
          lifted = { ...lifted, [panel.id]: originOf(panel, panel.group.api.height) };
          floatPanel(on.dock, panel);
        }
      });
    },
    popOut(id) {
      const panel = host && target(host, id);
      if (!panel || !host || host.mobile()) return;
      endFull(host);
      if (panel.group.api.location.type === "popout") return;
      lifted = { ...lifted, [panel.id]: originOf(panel, panel.group.api.height) };
      void popOut(host.dock, panel, host.windowClass).then(changed);
    },
    stretch() {
      const group = host?.dock.groups.find(
        (each) =>
          inGrid(each) &&
          each.panels.length > 0 &&
          each.panels.every(({ id }) => host?.views.get(id)?.defaultPlacement === "below"),
      );
      if (!host || !group || hid) return;
      const { below, tall } = host;
      group.api.setSize({ height: group.api.height > (below + tall) / 2 ? below : tall });
    },
    undo: () => step(past, future),
    redo: () => step(future, past),
    reset() {
      if (!host || host.mobile()) return;
      act((on) => {
        if (on.name) forgetEnvelope(on.name);
        if (first) load(on, first);
      });
    },
  };
  return layout;
}
