import { z } from "zod";

/**
 * Text that is a string with something other than whitespace in it (a pattern, so the case-format
 * JSON Schema can say the same; ADR-029). The value
 * is kept exactly as written: prepared-case v2 pins the evidence bytes, so
 * nothing here trims or normalises.
 */
export const Text = z.string().regex(/\S/, "must not be blank");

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
  .regex(
    /^(?![A-Za-z]:)(?!\.{1,2}(?:\/|$))[^/\\]+(?:\/(?!\.{1,2}(?:\/|$))[^/\\]+)*$/,
    "must be a relative path inside the case folder",
  );

/** A probability-style confidence from 0 to 1. */
export const Confidence = z.number().min(0).max(1);

/** Confidence as real cases write it, kept as the word and never turned into a number (ADR-031). */
export const ConfidenceWord = z.enum(["high", "medium", "low"]);
export type ConfidenceWord = z.infer<typeof ConfidenceWord>;

/** What a record or an edge states: a number from 0 to 1, or one of the three words. */
export const StatedConfidence = z.union([Confidence, ConfidenceWord]);
export type StatedConfidence = z.infer<typeof StatedConfidence>;
