import { colors } from "./color";
import { motion } from "./motion";
import { opacity } from "./opacity";
import { radii, shadows } from "./radius";
import { breakpoints, sizes } from "./size";
import { spacing } from "./space";
import { typography } from "./type";
import { zIndex } from "./z";

export { breakpoints, colors, motion, opacity, radii, shadows, sizes, spacing, typography, zIndex };

export const tokens = {
  ...colors,
  ...typography,
  ...spacing,
  ...sizes,
  ...radii,
  ...motion,
  ...zIndex,
  ...opacity,
  ...shadows.dark,
  ...breakpoints,
} as const;

export type TokenName = keyof typeof tokens;
export type ColorToken = keyof typeof colors;
export type SizeToken = keyof typeof sizes;
export type MotionToken = keyof typeof motion;

export const tokenNames = Object.keys(tokens).sort() as TokenName[];
