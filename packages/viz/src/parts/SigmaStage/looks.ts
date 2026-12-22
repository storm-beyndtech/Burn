/**
 * What sigma draws an item with, read by sigma's own evaluator (BW-06-25): the views give sigma
 * declarations, not functions, so a test asks sigma what a declaration means for an item with
 * given attributes and flags, and what the declaration depends on.
 */

// sigma's evaluator module reads WebGL's constants as it loads; jsdom has none.
const scope = globalThis as Record<string, unknown>;
scope.WebGL2RenderingContext ??= class {};
scope.WebGLRenderingContext ??= class {};
const { analyzeStyleDeclaration, evaluateEdgeStyle, evaluateNodeStyle } = await import(
  "sigma/types"
);

type Groups = { nodes?: unknown; edges?: unknown };
type Flags = Record<string, boolean> | undefined;
export type Look = Record<string, unknown>;

/** A node's display values under `styles`, given its attributes and its flags. */
export const nodeLook = (styles: unknown, attributes: Record<string, unknown>, flags?: Flags) =>
  evaluateNodeStyle(
    (styles as Groups).nodes as never,
    attributes,
    (flags ?? {}) as never,
    {} as never,
    null as never,
  ) as unknown as Look;

/** An edge's display values under `styles`, given its attributes and its flags. */
export const edgeLook = (styles: unknown, attributes: Record<string, unknown>, flags?: Flags) =>
  evaluateEdgeStyle(
    (styles as Groups).edges as never,
    attributes,
    (flags ?? {}) as never,
    {} as never,
    null as never,
  ) as unknown as Look;

/**
 * What sigma reads the declaration as depending on: "static", "item-state", or "graph-state",
 * which re-evaluates every item at each pan, zoom and hover.
 */
export const dependencyOf = (styles: unknown, group: "nodes" | "edges") =>
  analyzeStyleDeclaration((styles as Groups)[group] as never).dependency;
