import { z } from "zod";

/**
 * Text that is a string with something other than whitespace in it. The value
 * is kept exactly as written: prepared-case v2 pins the evidence bytes, so
 * nothing here trims or normalises.
 */
export const Text = z.string().refine((value) => value.trim().length > 0, "must not be blank");

/** The three evidence tiers. They are never mixed in one list (AGENTS.md). */
export const Tier = z.enum(["observed", "derived", "hypothesis"]);
export type Tier = z.infer<typeof Tier>;

/** A lowercase hex SHA-256 digest, as the fork writes it. */
export const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, "must be a lowercase hex SHA-256");

/** An ISO 8601 timestamp with a time zone, so two of them always compare. */
export const Timestamp = z.iso.datetime({ offset: true });

/**
 * A path inside the case folder: forward slashes, no leading slash, drive
 * letter, empty segment, `.` or `..`.
 */
export const RelativePath = z
  .string()
  .min(1)
  .refine(
    (path) =>
      !path.includes("\\") &&
      !/^[A-Za-z]:/.test(path) &&
      path.split("/").every((part) => part !== "" && part !== "." && part !== ".."),
    "must be a relative path inside the case folder",
  );

/** A probability-style confidence from 0 to 1. */
export const Confidence = z.number().min(0).max(1);
