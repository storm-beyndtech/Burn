import { colorToArray } from "sigma/utils";

/**
 * BW-06-44: the case map's links, drawn in WebGL on a canvas under the 2D one (ADR-044, amended).
 * As paths on a 2D canvas the launch desk's 2,250 took an integrated GPU hundreds of milliseconds a
 * frame. The renderer still decides what is drawn and how; this only draws it. As with paths, the
 * links of one run don't add up where they cross, and each run lies over those before it.
 */
export interface LinkRun {
  colour: string;
  /** Opacity, and line width, dash and gap in CSS pixels. No dash is a solid line. */
  alpha: number;
  width: number;
  dash: readonly number[];
  /** The links, `FLOATS_A_LINE` numbers each. */
  lines: number[];
}

/** A link's numbers: its ends and the x both control points share, or a loop's middle and radius. */
export const FLOATS_A_LINE = 6;
/** Adds a link to a run's `lines`. */
export const line = (
  lines: number[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  bend: number,
) => lines.push(ax, ay, bx, by, bend, 0);
/** Adds a circle, for a wallet that paid itself. */
export const loop = (lines: number[], x: number, y: number, radius: number) =>
  lines.push(x, y, x, y, x, radius);

export interface LinkCamera {
  x: number;
  y: number;
  k: number;
}

export interface LinkCanvas {
  /** False while there is no context to draw with: the links go on the 2D canvas then. */
  readonly ready: boolean;
  /** Draws the runs, in order, over a clear canvas of this size in device pixels. */
  draw(
    runs: readonly LinkRun[],
    camera: LinkCamera,
    ratio: number,
    width: number,
    height: number,
  ): void;
  kill(): void;
}

/** What the shader takes a line: the link's own numbers, then its width, dash and gap. */
const FLOATS = FLOATS_A_LINE + 3;
/** A curve is this many straight pieces at least and at most, by how long it is on screen:
 * enough that close up it is never half a pixel off the curve the dots run on. */
const PIECES = [12, 192] as const;

const LINES = `#version 300 es
in vec4 a_ends;
in vec2 a_curve;
in vec3 a_look;
uniform vec3 u_camera;
uniform vec2 u_size;
uniform float u_ratio;
uniform float u_pieces;
out float v_across;
out float v_along;
flat out vec3 v_look;
vec2 at(float t) {
  if (a_curve.y > 0.0) {
    float turn = t * 6.283185307;
    return a_ends.xy + a_curve.y * vec2(cos(turn), sin(turn));
  }
  float u = 1.0 - t;
  float inner = 3.0 * u * t;
  return vec2(
    u * u * u * a_ends.x + inner * a_curve.x + t * t * t * a_ends.z,
    mix(a_ends.y, a_ends.w, t * t * (3.0 - 2.0 * t))
  );
}
void main() {
  float zoom = u_camera.z * u_ratio;
  float step = float(gl_VertexID / 2);
  float t = step / u_pieces;
  vec2 way = at(min(1.0, t + 0.004)) - at(max(0.0, t - 0.004));
  vec2 across = length(way) > 0.0 ? normalize(vec2(-way.y, way.x)) : vec2(0.0, 1.0);
  v_look = a_look * u_ratio;
  v_across = (float(gl_VertexID % 2) * 2.0 - 1.0) * (v_look.x * 0.5 + 1.0);
  v_along = 0.0;
  // Only a dash needs to know how far along the link it is.
  if (a_look.z > 0.0) {
    vec2 last = at(0.0);
    for (float each = 1.0; each <= step; each += 1.0) {
      vec2 next = at(each / u_pieces);
      v_along += distance(last, next);
      last = next;
    }
    v_along *= zoom;
  }
  vec2 place = at(t) * zoom + u_camera.xy * u_ratio + across * v_across;
  gl_Position = vec4(place.x / u_size.x * 2.0 - 1.0, 1.0 - place.y / u_size.y * 2.0, 0.0, 1.0);
}`;
/** How much of the pixel the line covers, in one ink. Dashes have round ends. */
const COVER = `#version 300 es
precision highp float;
in float v_across;
in float v_along;
flat in vec3 v_look;
uniform vec4 u_ink;
out vec4 ink;
void main() {
  float off = abs(v_across);
  if (v_look.z > 0.0) {
    float turn = v_look.y + v_look.z;
    float on = mod(v_along, turn);
    float past = on <= v_look.y ? 0.0 : min(on - v_look.y, turn - on);
    off = length(vec2(past, off));
  }
  ink = u_ink * clamp(v_look.x * 0.5 + 0.5 - off, 0.0, min(1.0, v_look.x));
}`;
const WHOLE = `#version 300 es
void main() {
  gl_Position = vec4(vec2(gl_VertexID % 2, gl_VertexID / 2) * 4.0 - 1.0, 0.0, 1.0);
}`;
const INK = `#version 300 es
precision mediump float;
uniform sampler2D u_cover;
uniform vec4 u_ink;
out vec4 ink;
void main() {
  ink = u_ink * texelFetch(u_cover, ivec2(gl_FragCoord.xy), 0).r;
}`;

function programOf(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** The linter takes `useProgram` for a React hook. */
// biome-ignore lint/correctness/useHookAtTopLevel: it is WebGL's
const drawWith = (gl: WebGL2RenderingContext, program: WebGLProgram) => gl.useProgram(program);

/** Everything that lives in one WebGL context; null when it can't be had. */
function toolsOf(gl: WebGL2RenderingContext) {
  const lines = programOf(gl, LINES, COVER);
  const ink = programOf(gl, WHOLE, INK);
  if (!lines || !ink) return null;
  const shape = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(shape);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const places = (
    [
      ["a_ends", 4],
      ["a_curve", 2],
      ["a_look", 3],
    ] as const
  ).map(([name, size]) => ({ place: gl.getAttribLocation(lines, name), size }));
  for (const { place } of places) {
    gl.enableVertexAttribArray(place);
    gl.vertexAttribDivisor(place, 1);
  }
  const bare = gl.createVertexArray();
  const cover = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, cover);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cover, 0);
  const at = (program: WebGLProgram, name: string) => gl.getUniformLocation(program, name);
  return {
    lines,
    ink,
    shape,
    places,
    buffer,
    bare,
    cover,
    frame,
    camera: at(lines, "u_camera"),
    size: at(lines, "u_size"),
    ratio: at(lines, "u_ratio"),
    pieces: at(lines, "u_pieces"),
    lineInk: at(lines, "u_ink"),
    colour: at(ink, "u_ink"),
  };
}

/** `changed` is called when the context is lost or back: the map is drawn again, on what there is. */
export function createLinkCanvas(canvas: HTMLCanvasElement, changed: () => void): LinkCanvas {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, alpha: true });
  let tools = gl ? toolsOf(gl) : null;
  let sized = "";
  const inks = new Map<string, readonly number[]>();
  const inkOf = (colour: string) => {
    let ink = inks.get(colour);
    if (!ink) {
      ink = colorToArray(colour).map((channel) => channel / 255);
      inks.set(colour, ink);
    }
    return ink;
  };
  const lost = (event: Event) => {
    event.preventDefault();
    tools = null;
    changed();
  };
  const back = () => {
    sized = "";
    tools = gl ? toolsOf(gl) : null;
    changed();
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", back);

  return {
    get ready() {
      return tools !== null;
    },
    draw(runs, camera, ratio, width, height) {
      if (!gl || !tools) return;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (sized !== `${width} ${height}`) {
        sized = `${width} ${height}`;
        gl.bindTexture(gl.TEXTURE_2D, tools.cover);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      }
      const count = runs.reduce((sum, run) => sum + run.lines.length / FLOATS_A_LINE, 0);
      const data = new Float32Array(count * FLOATS);
      let put = 0;
      let longest = 0;
      for (const { lines, width: wide, dash } of runs) {
        for (let from = 0; from < lines.length; from += FLOATS_A_LINE) {
          for (let each = 0; each < FLOATS_A_LINE; each += 1)
            data[put + each] = lines[from + each] as number;
          data[put + 6] = wide;
          data[put + 7] = dash[0] ?? 0;
          data[put + 8] = dash[1] ?? 0;
          const [ax, ay, bx, by, bend, radius] = data.subarray(put, put + 6) as unknown as number[];
          longest = Math.max(
            longest,
            Math.abs((bx as number) - (ax as number)) + Math.abs((by as number) - (ay as number)),
            2 * Math.abs((bend as number) - (ax as number)),
            7 * (radius as number),
          );
          put += FLOATS;
        }
      }
      const pieces = Math.round(
        Math.min(PIECES[1], Math.max(PIECES[0], Math.sqrt(longest * camera.k * ratio) * 1.2)),
      );

      gl.viewport(0, 0, width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (count === 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, tools.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
      drawWith(gl, tools.lines);
      gl.uniform3f(tools.camera, camera.x, camera.y, camera.k);
      gl.uniform2f(tools.size, width, height);
      gl.uniform1f(tools.ratio, ratio);
      gl.uniform1f(tools.pieces, pieces);
      gl.enable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);

      let first = 0;
      for (const { colour, alpha, lines } of runs) {
        const many = lines.length / FLOATS_A_LINE;
        const [r = 0, g = 0, b = 0, a = 1] = inkOf(colour);
        const opacity = a * alpha;
        const ink = [r * opacity, g * opacity, b * opacity, opacity] as const;
        // What several links cover is added up first and inked once, so crossings stay even. One
        // link crosses nothing, and goes straight on.
        const alone = many === 1;
        gl.bindFramebuffer(gl.FRAMEBUFFER, alone ? null : tools.frame);
        if (!alone) gl.clear(gl.COLOR_BUFFER_BIT);
        drawWith(gl, tools.lines);
        gl.uniform4f(tools.lineInk, ...(alone ? ink : ([1, 1, 1, 1] as const)));
        gl.bindVertexArray(tools.shape);
        // WebGL 2 has no first instance: the attributes start further on instead.
        gl.bindBuffer(gl.ARRAY_BUFFER, tools.buffer);
        let from = first * FLOATS;
        for (const { place, size } of tools.places) {
          gl.vertexAttribPointer(place, size, gl.FLOAT, false, FLOATS * 4, from * 4);
          from += size;
        }
        gl.blendFunc(gl.ONE, alone ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (pieces + 1) * 2, many);
        first += many;
        if (alone) continue;

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        drawWith(gl, tools.ink);
        gl.bindVertexArray(tools.bare);
        gl.bindTexture(gl.TEXTURE_2D, tools.cover);
        gl.uniform4f(tools.colour, ...ink);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
    kill() {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      if (!gl || !tools) return;
      for (const program of [tools.lines, tools.ink]) gl.deleteProgram(program);
      gl.deleteBuffer(tools.buffer);
      gl.deleteTexture(tools.cover);
      gl.deleteFramebuffer(tools.frame);
      for (const shape of [tools.shape, tools.bare]) gl.deleteVertexArray(shape);
      tools = null;
    },
  };
}
