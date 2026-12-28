// BW-07-17: a case's layout as it is kept between visits. It is read before the first paint, so it
// lives in localStorage, which answers at once: the views never open in one place and jump to
// another.
import type { SavedDock } from "./dock";
import type { Origin } from "./float";
import type { Parked } from "./hide-show";
import { migrations } from "./migrations";

export interface Envelope {
  schema: number;
  /** What dockview's `toJSON` gave. */
  dockview: SavedDock;
  /** The views put away, and where each was. */
  hidden: readonly Parked[];
  /** Where each view that floats, or has a window, goes back to. */
  lifted: Readonly<Record<string, Origin>>;
}

/** The version written now: one more than the last migration starts from. */
export const SCHEMA = migrations.length + 1;

const keyFor = (name: string) => `burn.layout.${name}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isParked = (value: unknown): value is Parked =>
  isRecord(value) &&
  typeof value.view === "string" &&
  typeof value.group === "string" &&
  typeof value.index === "number";

const isOrigin = (value: unknown): value is Origin =>
  isRecord(value) &&
  typeof value.group === "string" &&
  typeof value.index === "number" &&
  typeof value.height === "number";

/** Brings what was stored up to this version. Undefined for anything that isn't a layout. */
export function parseEnvelope(text: string): Envelope | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(value) || typeof value.schema !== "number") return undefined;
  const { schema } = value;
  if (!Number.isInteger(schema) || schema < 1 || schema > SCHEMA) return undefined;
  for (const step of migrations.slice(schema - 1)) value = step(value as Record<string, unknown>);
  const { dockview, hidden, lifted } = value as Record<string, unknown>;
  if (!isRecord(dockview) || !isRecord(dockview.panels) || !isRecord(dockview.grid))
    return undefined;
  if (!Array.isArray(hidden) || !hidden.every(isParked)) return undefined;
  if (!isRecord(lifted) || !Object.values(lifted).every(isOrigin)) return undefined;
  return {
    schema: SCHEMA,
    dockview: dockview as unknown as SavedDock,
    hidden,
    lifted: lifted as Record<string, Origin>,
  };
}

/** The layout a case was left in, if it was and storage can be read. */
export function readEnvelope(name: string): Envelope | undefined {
  try {
    const text = window.localStorage.getItem(keyFor(name));
    return text === null ? undefined : parseEnvelope(text);
  } catch {
    return undefined;
  }
}

export function writeEnvelope(name: string, envelope: Envelope) {
  try {
    window.localStorage.setItem(keyFor(name), JSON.stringify(envelope));
  } catch {
    // Storage is off or full: the layout holds for this visit.
  }
}

export function forgetEnvelope(name: string) {
  try {
    window.localStorage.removeItem(keyFor(name));
  } catch {
    // Nothing was kept, then.
  }
}
