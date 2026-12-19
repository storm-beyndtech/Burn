import { sha256Hex } from "../import/prepared-case-v2";
import { collisionKey, type InputManifest, type ManifestFile } from "../schema/manifest";
import { RelativePath } from "../schema/primitives";
import type { CaseChange, CaseSource } from "../sources/CaseSource";

/**
 * Sealing an input manifest (ADR-032, BW-05-12): reads a case through its source, lists and reads
 * only, and records every allowed file's path, length and SHA-256. A source that changes while
 * it's read can't give a consistent set, and sealing says so instead of mixing two states.
 */

/** Why a file is left out of a manifest. */
export type Exclusion = "itself" | "cache" | "ui-state" | "secret" | "system";

/** The rules, first match wins. Paths are matched lowercased. */
const RULES: [Exclusion, RegExp][] = [
  ["cache", /^\.burn\/cache\/|(^|\/)node_modules\/|(^|\/)\.cache\//],
  ["ui-state", /^\.burn\/|^\.obsidian\/|(^|\/)\.trash\//],
  // Key files and config files named for credentials. A note about a secret is evidence, not one.
  [
    "secret",
    /(^|\/)\.env(\.[^/]*)?$|\.(pem|key|p12|pfx)$|(^|\/)[^/]*(credential|secret)[^/]*\.(json|ya?ml|toml|ini|cfg)$/,
  ],
  ["system", /(^|\/)(\.ds_store|thumbs\.db|desktop\.ini)$|^\.git\//],
];

/** Why `path` is left out of a manifest, or `null` when it belongs in it. */
export function excluded(path: string, self?: string): Exclusion | null {
  if (path === self) return "itself";
  const lower = path.toLowerCase();
  for (const [reason, rule] of RULES) if (rule.test(lower)) return reason;
  return null;
}

export type SealResult =
  | {
      ok: true;
      manifest: InputManifest;
      /** `sha256:` of the manifest's canonical form. */
      digest: string;
      left: { path: string; reason: Exclusion }[];
    }
  | {
      ok: false;
      reason: "inconsistent" | "invalid-path" | "collision";
      paths: string[];
    };

const byPath = (a: { path: string }, b: { path: string }) =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

/**
 * The manifest's canonical form: keys in order, files by path. Listing files in another order
 * gives the same text, so the same digest.
 */
export function canonicalManifest(manifest: InputManifest): string {
  const files = [...manifest.files]
    .sort(byPath)
    .map((file) => ({ bytes: file.bytes, path: file.path, sha256: file.sha256 }));
  return JSON.stringify({
    files,
    namespace: manifest.namespace,
    network: manifest.network,
    version: manifest.version,
  });
}

interface Platform {
  TextEncoder: new () => { encode(text: string): Uint8Array };
}
const encoder = new (globalThis as unknown as Platform).TextEncoder();

export async function manifestDigest(manifest: InputManifest): Promise<string> {
  return `sha256:${await sha256Hex(encoder.encode(canonicalManifest(manifest)))}`;
}

/**
 * Seals the files of `source` into a manifest. `self` is where the manifest will be written, so
 * it's left out. `network` is the case's declared network; leave it out for `unknown`.
 */
export async function sealManifest(
  source: CaseSource,
  options: { namespace: string; network?: string | undefined; self?: string | undefined },
): Promise<SealResult> {
  const changed = new Set<string>();
  const stop = source.watch((changes: CaseChange[]) => {
    for (const change of changes) changed.add(change.path);
  });
  try {
    const entries = (await source.list()).filter((entry) => entry.kind === "file");
    const invalid = entries.filter((entry) => !RelativePath.safeParse(entry.path).success);
    if (invalid.length)
      return { ok: false, reason: "invalid-path", paths: invalid.map((e) => e.path) };
    const keys = new Map<string, string[]>();
    for (const entry of entries) {
      const key = collisionKey(entry.path);
      keys.set(key, [...(keys.get(key) ?? []), entry.path]);
    }
    const colliding = [...keys.values()].filter((paths) => paths.length > 1).flat();
    if (colliding.length) return { ok: false, reason: "collision", paths: colliding.sort() };

    const files: ManifestFile[] = [];
    const left: { path: string; reason: Exclusion }[] = [];
    const resized: string[] = [];
    for (const entry of entries) {
      const reason = excluded(entry.path, options.self);
      if (reason) {
        left.push({ path: entry.path, reason });
        continue;
      }
      const bytes = await source.read(entry.path);
      if (entry.kind === "file" && bytes.byteLength !== entry.size) resized.push(entry.path);
      files.push({
        path: entry.path,
        bytes: bytes.byteLength,
        sha256: `sha256:${await sha256Hex(bytes)}`,
      });
    }
    const unsettled = [...new Set([...changed, ...resized])]
      .filter((path) => excluded(path, options.self) === null)
      .sort();
    if (unsettled.length) return { ok: false, reason: "inconsistent", paths: unsettled };

    const manifest: InputManifest = {
      version: 1,
      namespace: options.namespace,
      network: options.network ?? "unknown",
      files: files.sort(byPath),
    };
    return { ok: true, manifest, digest: await manifestDigest(manifest), left: left.sort(byPath) };
  } finally {
    stop();
  }
}
