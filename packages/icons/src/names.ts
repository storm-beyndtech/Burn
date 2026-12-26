// BW-03-08: the one list of UI icons (06-icons). Icons are named by role, never by glyph; the
// glyph behind a role is one line in a set (sets/lucide.ts). Adding a role starts here.
export const iconNames = [
  // Chrome
  "explorer",
  "search",
  "entities",
  "timeline",
  "graph",
  "settings",
  "close",
  "chevron-right",
  "chevron-down",
  "more",
  "plus",
  "theme",
  // Layout
  "split-right",
  "split-down",
  "maximise",
  "restore",
  "float",
  "popout",
  "hide",
  // Actions
  "filter",
  "sort",
  "copy",
  "check",
  "external-link",
  "split",
  "pin",
  "refresh",
  "play",
  "pause",
  // Files
  "folder",
  "folder-open",
  "open-file",
  // Ordering
  "move-up",
  "move-down",
  // Camera
  "zoom-in",
  "zoom-out",
  "fit",
  "focus",
  // Status
  "warning",
  "error",
  "info",
  "step",
  "seal",
  "publish",
  "agent",
  "cost",
  "flow",
  "heatmap",
  // Domain
  "wallet",
  "token",
  "transaction",
  "program",
  "receipt",
  "observation",
  "hypothesis",
  "derived",
  "trace",
  "replay",
] as const;

export type IconName = (typeof iconNames)[number];
