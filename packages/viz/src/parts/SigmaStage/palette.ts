import { type EdgeLayer, type FragmentLayer, layerDashed, type Mat4 } from "sigma/rendering";
import { colorToArray } from "sigma/utils";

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
  mat4 palette[${blocks}] = mat4[${blocks}](${block.join(", ")});
  return palette[at / 4][at % 4];
}
`;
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
    nodeLayer: {
      name: "ink",
      uniforms,
      attributes: [
        { name: "ink", size: 4, type: UNSIGNED_BYTE, normalized: true, source: "color" },
      ],
      glsl: `${lookUp}
vec4 layer_ink(vec4 code, ${block.map((name) => `mat4 ${name}`).join(", ")}) {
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
      ],
      glsl: `${dashes.glsl}
${lookUp}
vec4 layer_ink(EdgeContext ctx) {
  vec4 mark = layer_dashed(ctx);
  return inkOf(v_color) * (mark.r + mark.g * v_gapFill);
}
`,
    },
  };
}
