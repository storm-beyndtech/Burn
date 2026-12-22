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

const { colorToArray } = await import("sigma/utils");
const { HIDDEN } = await import("./mask");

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

/**
 * The colour a palette code is drawn in, read as the shader reads it: from the uniforms of the
 * node layer the view gave sigma (BW-06-29). `rgba` puts a skin's colour in the same form.
 */
export function inkOf(primitives: unknown, code: unknown): string {
  const [layer] = (
    primitives as { nodes: { layers: { uniforms: { value: ArrayLike<number> }[] }[] } }
  ).nodes.layers;
  const at = colorToArray(String(code))[0];
  const block = layer?.uniforms[at >> 2]?.value ?? [];
  return bytes(
    Array.from(block)
      .slice((at % 4) * 4, (at % 4) * 4 + 4)
      .map((share) => share * 255),
  );
}
export const rgba = (colour: string) => bytes(colorToArray(colour));
const bytes = (channels: readonly number[]) => channels.map(Math.round).join(" ");

/**
 * Whether the masks hide an item, read as the shaders read it: from the texture the layer uploads
 * before it draws, at the item's slot (BW-06-29).
 */
export function hiddenBy(primitives: unknown, group: "nodes" | "edges") {
  type Lifecycle = (context: { gl: unknown }) => { beforeRender(): void };
  type Layers = { layers: [{ lifecycle: Lifecycle }] };
  const [layer] = (primitives as { nodes: Layers; edges: Layers })[group].layers;
  let texels: ArrayLike<number> = [];
  const gl = new Proxy(
    {},
    {
      get: (_, name) => (name === "texImage2D" ? (...all: unknown[]) => upload(all.at(-1)) : noop),
    },
  );
  const noop = () => ({});
  const upload = (bytes: unknown) => {
    texels = bytes as ArrayLike<number>;
  };
  layer.lifecycle({ gl }).beforeRender();
  return (attributes: Record<string, unknown>) => texels[attributes.slot as number] === HIDDEN;
}
