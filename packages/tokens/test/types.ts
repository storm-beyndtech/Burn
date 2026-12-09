import {
  type ColorToken,
  type MotionToken,
  type SizeToken,
  type TokenName,
  tokens,
} from "../dist/tokens.js";

export const color: ColorToken = "surface0";
export const size: SizeToken = "rowHeight";
export const motion: MotionToken = "motionFast";
export const name: TokenName = "bpMobile";
export const breakpoint: 768 = tokens.bpMobile;
export const defaultSurface: "#0e0d0c" = tokens.surface0;

// @ts-expect-error BW-02-02: unknown token names must not compile.
export const unknownName: TokenName = "unlistedValue";
// @ts-expect-error BW-02-02: density tokens are not colour tokens.
export const wrongGroup: ColorToken = "rowHeight";
// @ts-expect-error BW-02-02: public token values are readonly.
tokens.surface0 = "#0e0d0c";
