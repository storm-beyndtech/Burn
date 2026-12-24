import { type EdgePath, pathLoop } from "sigma/rendering";
import type { StageEdge } from "./useSigmaStage";

/**
 * BW-06-42: a link from a node to itself, drawn as a run of short pieces.
 *
 * sigma gives every link the vertices of the most detailed path it knows, so its own loop, a curve
 * of 32 segments, made each straight link of the graph 66 vertices instead of 4: on the launch
 * desk 1.9 million a frame, and six frames a second while the GPU said nothing. Cut into pieces a
 * segment each, only a loop pays for its curve.
 */
export const LOOP_PIECES = 24;
/** WebGL's. */
const FLOAT = 5126;
/** How far apart a loop leaves and enters its node, and how far out it goes, in node radii. */
const SPREAD = (80 * Math.PI) / 180;
const NEAREST = 4;

/** What a piece of a loop holds beside its link's own attributes. */
export interface LoopPiece {
  /** Where on the loop's curve the piece starts and ends. */
  loopFrom: number;
  loopTo: number;
  /** How many pieces come before it and after it, so the dashes run on over the whole loop. */
  loopBefore: number;
  loopAfter: number;
  loopRadius: number;
}

/**
 * Where to cut the curve for pieces of one length, which lets the dashes run on. The curve is
 * sigma's cubic Bézier; its shape, and so the cuts, are the same at every size.
 */
const cuts = (() => {
  const steps = 2_000;
  const [x, y] = [Math.cos(SPREAD / 2), Math.sin(SPREAD / 2)];
  const at = (t: number) => {
    const u = 1 - t;
    return [3 * t * u * (u + t) * x, 3 * t * u * (t - u) * y] as const;
  };
  const along = [0];
  for (let step = 1; step <= steps; step += 1) {
    const [a, b] = [at((step - 1) / steps), at(step / steps)];
    along.push((along[step - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const whole = along[steps] as number;
  const inner = Array.from({ length: LOOP_PIECES - 1 }, (_, piece) => {
    const reach = (whole * (piece + 1)) / LOOP_PIECES;
    return along.findIndex((length) => length >= reach) / steps;
  });
  return [0, ...inner, 1];
})();

/**
 * The links as sigma draws them: each link from a node to itself as its pieces, the rest as they
 * are. Several loops on one node lie round each other.
 */
export function cutLoops<E extends StageEdge>(links: readonly E[]): (E & Partial<LoopPiece>)[] {
  if (!links.some(({ from, to }) => from === to)) return links as E[];
  const loops = new Map<string, number>();
  return links.flatMap((link): (E & Partial<LoopPiece>)[] => {
    if (link.from !== link.to) return [link];
    const inside = loops.get(link.from) ?? 0;
    loops.set(link.from, inside + 1);
    return Array.from({ length: LOOP_PIECES }, (_, piece) => ({
      ...link,
      id: piece === 0 ? link.id : `${link.id}#${piece}`,
      loopFrom: cuts[piece] as number,
      loopTo: cuts[piece + 1] as number,
      loopBefore: piece,
      loopAfter: LOOP_PIECES - 1 - piece,
      loopRadius: NEAREST + inside,
    }));
  });
}

/** sigma's loop, for one piece of it: a single straight segment, like every other link. */
export function pathLoopPiece(): EdgePath {
  const { spread: _, ...loop } = pathLoop();
  const number = (name: string) => ({ name, size: 1 as const, type: FLOAT });
  return {
    ...loop,
    segments: 1,
    linearParameterization: true,
    glsl: `${loop.glsl.replaceAll("path_loop_", "whole_loop_")}
vec2 path_loop_position(float t, vec2 source, vec2 target) {
  return whole_loop_position(mix(v_loopFrom, v_loopTo, t), source, target);
}
float path_loop_length(vec2 source, vec2 target) {
  return length(path_loop_position(1.0, source, target) - path_loop_position(0.0, source, target));
}
`,
    // The whole curve's, so the pieces' ends meet.
    analyticalTangentGlsl: `
vec2 path_loop_tangent(float t, vec2 source, vec2 target) {
  float at = mix(v_loopFrom, v_loopTo, t);
  return normalize(whole_loop_position(at + 0.01, source, target) - whole_loop_position(at - 0.01, source, target));
}
vec2 path_loop_normal(float t, vec2 source, vec2 target) {
  vec2 tangent = path_loop_tangent(t, source, target);
  return vec2(-tangent.y, tangent.x);
}
`,
    attributes: [...loop.attributes, number("loopFrom"), number("loopTo")],
    variables: {
      ...loop.variables,
      loopFrom: { type: "number", default: 0 },
      loopTo: { type: "number", default: 1 },
    },
  };
}
