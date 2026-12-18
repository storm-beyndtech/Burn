// BW-03-01: a theme is one JSON file that sets every colour token in 04-design-tokens and
// nothing else (07-themes, "Format"). Loading fails with the token named.
import { colors } from "@burn/tokens";
import { z } from "zod";

/** A token's CSS name without the dashes, as 04 and the theme files write it: `surface0` → `surface-0`. */
export function tokenName(key: string) {
  return key
    .replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
    .replace(/([a-z])(\d+)$/, (_, letter: string, digits: string) =>
      letter === "h" ? `${letter}${digits}` : `${letter}-${digits}`,
    );
}

/** Every colour token a theme must set, in the order 04 lists them. */
export const colorTokens = Object.keys(colors).map(tokenName);

const hex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const color = (token: string) =>
  z
    .string({
      error: (issue) =>
        issue.input === undefined ? `missing token ${token}` : `${token} must be a hex colour`,
    })
    .regex(hex, { error: `${token} must be a hex colour` });

export const themeSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: "id must be kebab-case" }),
  name: z.string().min(1),
  polarity: z.enum(["dark", "light"]),
  colors: z.strictObject(Object.fromEntries(colorTokens.map((token) => [token, color(token)])), {
    error: (issue) =>
      issue.code === "unrecognized_keys"
        ? `unknown token ${issue.keys.join(", ")}`
        : "colors must be an object",
  }),
  credits: z.string().nullable(),
});

export type Theme = z.infer<typeof themeSchema>;
export type Polarity = Theme["polarity"];

/** Thrown when a theme file does not match the schema; the message names each problem. */
export class ThemeError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid theme: ${problems.join("; ")}`);
    this.name = "ThemeError";
  }
}

/** Validates a theme file's parsed JSON. */
export function parseTheme(input: unknown): Theme {
  const result = themeSchema.safeParse(input);
  if (result.success) return result.data;
  throw new ThemeError(
    result.error.issues.map((issue) =>
      issue.path[0] === "colors" ? issue.message : `${issue.path.join(".")}: ${issue.message}`,
    ),
  );
}
