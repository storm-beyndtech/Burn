export const radii = {
  radiusControl: "4px",
  radiusPopover: "6px",
  radiusPane: "0",
  radiusPill: "999px",
  borderWidth: "1px",
  focusWidth: "1px",
  focusOffset: "-1px",
} as const;

export const shadows = {
  dark: {
    shadowPopover: "0 8px 24px rgb(0 0 0 / 0.50), 0 0 0 1px rgb(0 0 0 / 0.35)",
    shadowNone: "none",
  },
  light: {
    shadowPopover: "0 8px 24px rgb(28 26 23 / 0.14), 0 0 0 1px rgb(28 26 23 / 0.06)",
    shadowNone: "none",
  },
} as const;
