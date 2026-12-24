import { type EdgeLayer, type FragmentLayer, layerDashed, type Mat4 } from "sigma/rendering";
import { colorToArray } from "sigma/utils";
import { createMask, type Mask } from "./mask";

type Variables = Record<string, { type: "number"; default: number }>;

/**
 * BW-06-29: colours a theme switch changes without sigma re-reading a single item. An item's colour
 * is a code, its place in a palette, and the palette is a uniform the shaders look the code up in:
 * a new theme writes the uniform and draws once. Labels are the exception, since sigma writes a
 * label's colour into its glyphs: they bind to `labels`, which the stage reads again (`repaint`).
 */
export interface Palette {
  /** The colour sigma holds for `name`: its code, the same in every theme. */
  code(name: string): string;
  /** The colours by name, for `labelColor: { attribute, dict }`: one object, written in place. */
  readonly labels: Readonly<Record<string, string>>;
  /** New colours for the same names. */
  paint(colours: Readonly<Record<string, string>>): void;
  /** Which nodes and which edges the layers leave out, by the items' `slot`. */
  readonly nodeMask: Mask;
  readonly edgeMask: Mask;
  /** The variables the layers read, for the view's sigma primitives. */
  nodeVariables: Variables;
  edgeVariables: Variables;
  /** Fills a node with its code's colour. */
  nodeLayer: FragmentLayer;
  /**
   * sigma's dashes in the edge's code's colour, by its `dash` and `gap`. `gapFill` 1 draws the gaps
   * in it too, a solid line; 0 leaves them empty.
   */
  edgeLayer: EdgeLayer;
}

const FLOAT = 5126;
const UNSIGNED_BYTE = 5121;

export function createPalette(colours: Readonly<Record<string, string>>): Palette {
  const names = Object.keys(colours);
  // A code is a colour's red byte.
  if (names.length > 256) throw new Error(`a palette holds 256 colours, not ${names.length}`);
  const at = new Map(names.map((name, index) => [name, index]));
  const labels: Record<string, string> = {};
  // sigma has no array uniform, so the palette is matrices of four colours each. It hands every
  // uniform's value to WebGL at each draw, so colours written in place show in the next one.
  const blocks = Math.ceil(names.length / 4);
  const values = new Float32Array(blocks * 16);
  const uniforms = Array.from({ length: blocks }, (_, block) => ({
    name: `u_palette${block}`,
    type: "mat4" as const,
    value: values.subarray(block * 16, block * 16 + 16) as unknown as Mat4,
  }));
  const placeOf = (name: string) => {
    const index = at.get(name);
    if (index === undefined) throw new Error(`the palette has no ${name}`);
    return index;
  };
  const paint: Palette["paint"] = (next) => {
    names.forEach((name, index) => {
      const colour = next[name];
      if (colour === undefined) throw new Error(`the new palette has no ${name}`);
      labels[name] = colour;
      values.set(
        colorToArray(colour).map((channel) => channel / 255),
        index * 4,
      );
    });
  };
  paint(colours);

  const block = uniforms.map(({ name }) => name);
  const lookUp = `
vec4 inkOf(vec4 code) {
  int at = int(code.r * 255.0 + 0.5);
${block.map((name, index) => `  if (at < ${index * 4 + 4}) return ${name}[at % 4];`).join("\n")}
  return vec4(0.0);
}
`;
  const nodeMask = createMask("u_nodeMask");
  const edgeMask = createMask("u_edgeMask");
  // Red where a dash is and green where a gap is, mixed at a dash's soft ends.
  const dashes = layerDashed({
    dashColor: "#ff0000",
    gapColor: "#00ff00",
    dashSize: { attribute: "dash", default: 4 },
    gapSize: { attribute: "gap", default: 3 },
  });
  return {
    code: (name) => `rgb(${placeOf(name)}, 0, 0)`,
    labels,
    paint,
    nodeMask,
    edgeMask,
    nodeVariables: { slot: { type: "number", default: 0 } },
    edgeVariables: {
      dash: { type: "number", default: 4 },
      gap: { type: "number", default: 3 },
      gapFill: { type: "number", default: 0 },
      slot: { type: "number", default: 0 },
      loopBefore: { type: "number", default: 0 },
      loopAfter: { type: "number", default: 0 },
    },
    nodeLayer: {
      name: "ink",
      uniforms,
      attributes: [
        { name: "ink", size: 4, type: UNSIGNED_BYTE, normalized: true, source: "color" },
        { name: "slot", size: 1, type: FLOAT, source: "slot" },
      ],
      lifecycle: nodeMask.lifecycle,
      // A hidden node is put far outside its shape, which sigma leaves out when it draws and when
      // it picks. A discard here would do both too, but Direct3D fails to compile it.
      glsl: `${lookUp}${nodeMask.glsl}
vec4 layer_ink(vec4 code, float slot, ${block.map((name) => `mat4 ${name}`).join(", ")}) {
  if (hiddenAt(slot)) context.sdf = 1e6;
  return inkOf(code);
}
`,
    },
    edgeLayer: {
      name: "ink",
      uniforms: [...dashes.uniforms, ...uniforms],
      attributes: [
        ...dashes.attributes,
        { name: "a_gapFill", size: 1, type: FLOAT, source: "gapFill", defaultValue: 0 },
        { name: "a_slot", size: 1, type: FLOAT, source: "slot", defaultValue: 0 },
        { name: "a_loopBefore", size: 1, type: FLOAT, source: "loopBefore", defaultValue: 0 },
        { name: "a_loopAfter", size: 1, type: FLOAT, source: "loopAfter", defaultValue: 0 },
      ],
      lifecycle: edgeMask.lifecycle,
      glsl: `${dashes.glsl}
${lookUp}${edgeMask.glsl}
vec4 layer_ink(EdgeContext ctx) {
  if (hiddenAt(v_slot)) return vec4(0.0);
  // A solid link has no dashes to work out, and most links are solid.
  if (v_gapFill > 0.5) return inkOf(v_color);
  // The pieces of a loop are one length, and their dashes run on (loop.ts).
  ctx.distanceFromSource += v_loopBefore * v_edgeLength;
  ctx.distanceToTarget += v_loopAfter * v_edgeLength;
  vec4 mark = layer_dashed(ctx);
  return inkOf(v_color) * (mark.r + mark.g * v_gapFill);
}
`,
    },
  };
}
