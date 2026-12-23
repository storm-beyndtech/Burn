import { z } from "zod";
import { RelativePath, Text } from "./primitives";
import { Sha256Digest } from "./receipt";

/**
 * Two paths that would be one file on a case-insensitive or normalising file system (macOS,
 * Windows): compared after Unicode NFC and lowercasing.
 */
export const collisionKey = (path: string) => path.normalize("NFC").toLowerCase();

/** One file a result was computed from. */
export const ManifestFile = z.strictObject({
  path: RelativePath,
  /** Byte length. */
  bytes: z.number().int().min(0),
  sha256: Sha256Digest,
});
export type ManifestFile = z.infer<typeof ManifestFile>;

/**
 * The sealed input manifest (ADR-032, BW-05-12): exactly which files a result was computed from.
 * It leaves out itself, caches, UI state and secrets. `burn verify` reports and findings pin it
 * by its digest (`manifestDigest`), which doesn't depend on the order files are listed in.
 */
export const InputManifest = z
  .strictObject({
    version: z.literal(1),
    namespace: Text,
    /** The network the case declares, or `unknown` when it declares none (ADR-032). */
    network: Text,
    files: z.array(ManifestFile),
  })
  .refine(
    (manifest) =>
      new Set(manifest.files.map((file) => collisionKey(file.path))).size === manifest.files.length,
    { message: "two files have the same path, or paths that differ only in case", path: ["files"] },
  );
export type InputManifest = z.infer<typeof InputManifest>;
