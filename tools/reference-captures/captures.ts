// Every replay part with a 05-components row, from docs/intake/replay-reference.md: where it is,
// the state that shows it, and the widths it shows at. Several rows share one element where the
// replay draws them as one (the layer bank is the Toolbar, FilterPanel and FilterGroup).

/** The replay state a capture needs, entered by `enter` in capture.spec.ts. */
export type State =
  | "start"
  | "pane:Open threads"
  | "pane:Pinned"
  | "wallet"
  | "pinned"
  | "tied"
  | "pinned-pane"
  | "theme-menu";

export interface Capture {
  /** The 05-components row, as named there. */
  row: string;
  selector: string;
  state: State;
  /** The widths the replay shows it at; at the others it is hidden by the replay's layout. */
  widths: readonly Width[];
}

export const themes = [
  { id: "burn-dark", query: "" },
  { id: "rugburn-dark", query: "?theme=rugburn" },
  { id: "rugburn-light", query: "?theme=light" },
] as const;

export const widths = [1440, 430] as const;
export type Width = (typeof widths)[number];

/** Viewport heights: the replay study's desktop and compact captures. */
export const heights: Record<Width, number> = { 1440: 900, 430: 932 };

const both = widths;
const wide = [1440] as const;

export const captures: readonly Capture[] = [
  { row: "Workspace", selector: ".ws", state: "start", widths: both },
  { row: "Investigate", selector: ".ws", state: "start", widths: both },
  { row: "TitleBar", selector: ".ws-title", state: "start", widths: both },
  { row: "Mono", selector: ".ws-title__id", state: "start", widths: both },
  {
    row: "IconButton",
    selector: '.ws-title button[aria-label="Toggle pane"]',
    state: "start",
    widths: both,
  },
  { row: "ActivityBar", selector: ".ws-rail", state: "start", widths: both },
  {
    row: "ActivityBarItem",
    selector: ".ws-rail .ws-icon[data-active]",
    state: "start",
    widths: both,
  },
  { row: "Icon", selector: ".ws-rail .ws-icon[data-active] svg", state: "start", widths: both },
  { row: "Badge", selector: ".ws-rail .ws-icon b", state: "pinned", widths: both },
  { row: "OperationMap", selector: ".ws-map", state: "start", widths: both },
  { row: "Toolbar", selector: ".ws-layers", state: "start", widths: both },
  { row: "FilterPanel", selector: ".ws-layers", state: "start", widths: both },
  { row: "FilterGroup", selector: ".ws-layers", state: "start", widths: both },
  { row: "FilterChip", selector: ".ws-layers button[aria-pressed]", state: "start", widths: both },
  { row: "TimelineView", selector: ".ws-dock", state: "start", widths: both },
  { row: "Scrubber", selector: ".ws-clock", state: "start", widths: both },
  { row: "Timestamp", selector: ".ws-readout", state: "start", widths: both },
  { row: "StatusBar", selector: ".ws-status", state: "start", widths: wide },
  { row: "StatusBarItem", selector: ".ws-status", state: "start", widths: wide },
  { row: "PaneHeader", selector: ".ws-pane h2", state: "start", widths: wide },
  { row: "ListRow", selector: ".ws-pane li button", state: "start", widths: wide },
  { row: "Unresolved", selector: ".ws-pane", state: "pane:Open threads", widths: both },
  { row: "EmptyState", selector: ".ws-pane__empty", state: "pane:Pinned", widths: both },
  { row: "AnalystLog", selector: ".ws-pane", state: "pinned-pane", widths: both },
  { row: "Inspector", selector: ".ws-drawer", state: "wallet", widths: both },
  { row: "PropertiesSection", selector: ".ws-drawer dl", state: "wallet", widths: both },
  { row: "PropertyRow", selector: ".ws-drawer dl", state: "wallet", widths: both },
  { row: "Address", selector: ".ws-drawer dd.ws-mono", state: "wallet", widths: both },
  { row: "SectionHeader", selector: ".ws-drawer__section h3", state: "wallet", widths: both },
  { row: "EntityChip", selector: ".ws-link", state: "wallet", widths: both },
  {
    row: "ClaimsSection",
    selector: ".ws-drawer__section:has(.ws-cite)",
    state: "wallet",
    widths: both,
  },
  { row: "ClaimRow", selector: ".ws-cite", state: "wallet", widths: both },
  { row: "TextInput", selector: ".ws-note__text", state: "pinned", widths: both },
  { row: "SegmentedControl", selector: ".ws-note__stance", state: "tied", widths: both },
  { row: "Popover", selector: ".burn-theme-menu", state: "theme-menu", widths: both },
  {
    row: "ThemeOption",
    selector: '.burn-theme-menu [aria-checked="true"]',
    state: "theme-menu",
    widths: both,
  },
];
