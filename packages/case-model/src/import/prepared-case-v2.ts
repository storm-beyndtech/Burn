import type { z } from "zod";
import type { Case, Citation, Claim, Observation } from "../schema/case";
import {
  PreparedCaseV2Evidence,
  PreparedCaseV2Manifest,
  type PreparedCaseV2Record,
} from "../schema/prepared-case-v2";

/** The two required files of a prepared case, as raw bytes. */
export interface PreparedCaseV2Files {
  /** `case.json` */
  manifest: Uint8Array;
  /** `evidence.json`: hashed exactly as read, never reformatted first. */
  evidence: Uint8Array;
}

/** A v2 case in the workstation's types (ADR-021; mapping in docs/intake/case-format.md). */
export interface ImportedCase {
  case: Case;
  observations: Observation[];
  claims: Claim[];
  citations: Citation[];
}

export type PreparedCaseErrorCode = "invalid" | "changed" | "unrepresentable";

/**
 * Why a prepared case was refused. `changed` means `evidence.json` doesn't
 * match the manifest's SHA-256; `unrepresentable` means an export would lose a
 * field v2 has no place for.
 */
export class PreparedCaseError extends Error {
  readonly code: PreparedCaseErrorCode;
  readonly issues: readonly z.core.$ZodIssue[];

  constructor(
    code: PreparedCaseErrorCode,
    message: string,
    issues: readonly z.core.$ZodIssue[] = [],
  ) {
    super(message);
    this.name = "PreparedCaseError";
    this.code = code;
    this.issues = issues;
  }
}

/** The web platform pieces used here, typed narrowly so case-model needs no DOM lib. */
interface Platform {
  crypto: { subtle: { digest(algorithm: "SHA-256", data: Uint8Array): Promise<ArrayBuffer> } };
  TextDecoder: new (
    label: "utf-8",
    options: { fatal: boolean },
  ) => { decode(bytes: Uint8Array): string };
  TextEncoder: new () => { encode(text: string): Uint8Array };
}
const platform = globalThis as unknown as Platform;

const EVIDENCE_FILE = "evidence.json";

/** Lowercase hex SHA-256 of the bytes, as the fork computes it. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await platform.crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readJson(bytes: Uint8Array, file: string): unknown {
  try {
    return JSON.parse(new platform.TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new PreparedCaseError("invalid", `${file} is not UTF-8 JSON`);
  }
}

function parse<T>(schema: z.ZodType<T>, value: unknown, file: string): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new PreparedCaseError(
      "invalid",
      `${file} is not a valid prepared case v2 file`,
      result.error.issues,
    );
  }
  return result.data;
}

/**
 * Converts a prepared-case v2 case into Case, Observation, Claim and Citation.
 * The manifest is checked first, then the SHA-256 of the exact evidence bytes,
 * then the evidence itself. Every citation of every claim becomes a Citation,
 * in order; citations to records the case doesn't hold are `missing`.
 */
export async function importPreparedCaseV2(files: PreparedCaseV2Files): Promise<ImportedCase> {
  const manifest = parse(
    PreparedCaseV2Manifest,
    readJson(files.manifest, "case.json"),
    "case.json",
  );
  if ((await sha256Hex(files.evidence)) !== manifest.sha256) {
    throw new PreparedCaseError(
      "changed",
      `${EVIDENCE_FILE} differs from the SHA-256 in case.json`,
    );
  }
  const evidence = parse(
    PreparedCaseV2Evidence,
    readJson(files.evidence, EVIDENCE_FILE),
    EVIDENCE_FILE,
  );

  const held = new Set(evidence.records.map((record) => record.id));
  const observations = evidence.records.map(toObservation);
  const claims = evidence.claims.map(
    (claim): Claim => ({
      id: claim.id,
      statement: claim.statement,
      scope: claim.scope,
      level: claim.level,
      citations: [...claim.citations],
      ...(claim.correction === undefined ? {} : { correction: claim.correction }),
    }),
  );
  const citations = claims.flatMap((claim) =>
    claim.citations.map(
      (observation, position): Citation => ({
        id: `${claim.id}#${position}`,
        claim: claim.id,
        observation,
        position,
        status: held.has(observation) ? "present" : "missing",
      }),
    ),
  );

  return {
    case: {
      id: manifest.id,
      title: manifest.id,
      revision: manifest.revision,
      checksum: { algorithm: "sha256", file: EVIDENCE_FILE, value: manifest.sha256 },
      sourceFolders: [],
    },
    observations,
    claims,
    citations,
  };
}

function toObservation(record: PreparedCaseV2Record): Observation {
  return {
    id: record.id,
    title: record.title,
    source: record.source,
    ...(record.excerpt === undefined ? {} : { excerpt: record.excerpt }),
  };
}

/**
 * Writes an imported case back as prepared-case v2 files, in the fork's own
 * layout (two-space JSON, trailing newline, its key order), so a case the fork
 * exported comes back byte for byte. Citations aren't written on their own:
 * they are derived from the claims' `citations` lists. Refuses a case whose title or source folders v2
 * can't hold.
 */
export async function exportPreparedCaseV2(imported: ImportedCase): Promise<PreparedCaseV2Files> {
  const { case: kase } = imported;
  if (kase.title !== kase.id || kase.sourceFolders.length > 0) {
    throw new PreparedCaseError(
      "unrepresentable",
      "prepared case v2 has no title or source folders; this case would lose them",
    );
  }
  const evidence = {
    records: imported.observations.map((observation) => ({
      id: observation.id,
      title: observation.title,
      source: observation.source,
      ...(observation.excerpt === undefined ? {} : { excerpt: observation.excerpt }),
    })),
    claims: imported.claims.map((claim) => ({
      id: claim.id,
      statement: claim.statement,
      scope: claim.scope,
      level: claim.level,
      citations: claim.citations,
      ...(claim.correction === undefined ? {} : { correction: claim.correction }),
    })),
  };
  const encoder = new platform.TextEncoder();
  const evidenceBytes = encoder.encode(`${JSON.stringify(evidence, null, 2)}\n`);
  const manifest = {
    version: 2,
    id: kase.id,
    revision: kase.revision,
    sha256: await sha256Hex(evidenceBytes),
  };
  return {
    manifest: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
    evidence: evidenceBytes,
  };
}
