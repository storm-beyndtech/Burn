# Intake: prepared-case v2 field mapping

- **Ticket:** BW-04-02 (case schemas, ADR-021)
- **Sources:** the format only; no file is copied.
  - **F**: the fork's `BURN-CASE-FORMAT.md`, "Prepared case v2", at burn-release `c586911063d9e7585d7262f65d2f821f1882f55b`.
  - **V**: the fork's reader, `packages/app/src/burn/vault.js` (`openVault`), at the same commit. Where F is silent, V's checks are the rule.
  - **X**: the fork's writer, `packages/app/src/burn/case-draft-machine.ts` (`prepareCase`), at the same commit. It fixes the byte layout: `JSON.stringify(value, null, 2)` plus a trailing newline, keys in the order below.
- **Purpose:** Write down, from the real files, how a v2 case becomes the workstation's types, and which v2 fields have no home, so the schemas don't invent format rules quietly (ADR-021).
- **Provenance and licence:** the three sources are Burn files under the fork's `LICENSE-BURN` (Apache-2.0). No code crosses over: `packages/case-model/src/schema/prepared-case-v2.ts` and `src/import/prepared-case-v2.ts` are written new against F and V.
- **Destination:** `packages/case-model/src/schema/*.ts`, `packages/case-model/src/import/prepared-case-v2.ts`; synthetic fixture `packages/case-model/test/fixtures/prepared-case-v2/synthetic-launch/`.
- **Permitted changes:** none to the format. The reader may be stricter than V only where V would drop or alter data; each such point is listed under "Stricter than the fork".

## The files

| File | Required | Read by `importPreparedCaseV2` |
|---|---|---|
| `case.json` | yes | yes, first |
| `evidence.json` | yes | yes, after its SHA-256 matches `case.json` |
| `review.json` | no | no (see "Not imported") |

## Field mapping

### `case.json` → `Case`

| v2 field | Rule (F, V) | `Case` field | Notes |
|---|---|---|---|
| `version` | must be `2` | — | Checked, not stored: the import is the v2 path. |
| `id` | non-blank text | `id` | As written, never trimmed. |
| `revision` | non-blank text | `revision` | ADR-021 listed Case as id, title, checksum and source folders, with no home for `revision`. A review belongs to "the case ID and exact evidence revision" (F), so the revision can't be dropped: ADR-021 is amended to add it. |
| `sha256` | SHA-256 of the exact bytes of `evidence.json` | `checksum: { algorithm: "sha256", file: "evidence.json", value }` | Lowercase hex: V compares it with a lowercase hex digest, so any other spelling never opens in the fork either. |
| — | — | `title` | v2 has no title. The import sets it to `id`. |
| — | — | `sourceFolders` | v2 has no source folders: the source-folder promise in F belongs to an ordinary folder, not to a prepared case. The import sets `[]`. |

### `evidence.json` `records[]` → `Observation`

| v2 field | Rule (F, V) | `Observation` field |
|---|---|---|
| `id` | non-blank, unique among records | `id` |
| `title` | non-blank | `title` |
| `source` | non-blank (X writes the relative path of the cited file) | `source` |
| `excerpt` | optional; when present, non-blank | `excerpt` (absent stays absent) |

### `evidence.json` `claims[]` → `Claim`

| v2 field | Rule (F, V) | `Claim` field |
|---|---|---|
| `id` | non-blank, unique among claims | `id` |
| `statement` | non-blank | `statement` |
| `scope` | non-blank | `scope` |
| `level` | `observed`, `derived` or `hypothesis` | `level` (the shared `Tier`) |
| `citations` | array of non-blank record ids; may be empty, may repeat, may name a record the case doesn't hold | `citations`, unchanged and in order |
| `correction` | optional; when present, non-blank | `correction` (absent stays absent) |

At least one claim is required (V).

### Citations → `Citation`

ADR-021 says "v2 records become Observation, each with one Receipt per citation". In v2 the citations live on claims, not on records, so the import reads it as: **each citation of each claim becomes one Citation**, linking that claim to the cited observation. (Named `Receipt` until BW-04-21; ADR-031 keeps "receipt" for ADR-025's chain read.)

| `Citation` field | Value |
|---|---|
| `id` | `<claim id>#<position>` |
| `claim` | the claim's `id` |
| `observation` | the cited record id, as written |
| `position` | the citation's index in `citations` (0-based), so a repeated citation keeps both |
| `status` | `present` if a record with that id is in the case, else `missing` |

"Missing citations stay visible as missing coverage" (F): a citation to an absent record is a `missing` citation, never dropped. A claim with no citations has none, and the empty `citations` list is its visible gap.

These are citations, not the receipts of ADR-025, which record an RPC read that `burn verify` re-fetches.

## Not imported

| Item | Why |
|---|---|
| `review.json` | F: a review "is written separately" and belongs to the case id and evidence revision. It's analyst output, not case input. No M4 ticket reads it yet; whichever does must check it against `Case.id`, `Case.revision` and `Case.checksum.value`, as V does. It's listed here so it isn't lost. |
| Ordinary source folders | F's other promise (browse any folder) isn't a v2 file. The folder machine and the browser folder adapter (BW-04-07, BW-04-09) cover it. |

## Stricter than the fork

| Point | V | Here | Why |
|---|---|---|---|
| Unknown fields | ignored | refused (`invalid`) | Ignoring would drop them quietly (ADR-021). X never writes any. |
| Bytes that aren't UTF-8 | decoded with replacement characters | refused (`invalid`) | A replaced byte would change the text without changing the hash check's verdict on the original. |

Everything else matches V: same required fields, same blank-text rule (whitespace-only counts as blank), same uniqueness rules, same rule that citations needn't resolve.

## Export

`exportPreparedCaseV2` writes the two files back in X's layout, so a case the fork exported round-trips byte for byte, and its SHA-256 with it (tested on the fixture). Citations aren't written on their own; they come from each claim's `citations` list. A case whose `title` differs from its `id`, or that has source folders, is refused (`unrepresentable`), because v2 has nowhere to keep them.

## New types (not in v2)

Defined by ADR-021 and amended by ADR-028. They have no v2 source.

| Type | Schema notes |
|---|---|
| `Entity` | `{ id, chain: "solana", kind, address, label?, firstSeen?, lastSeen? }`. `wallet`, `token` and `program` take a 32-byte base58 public key; `tx` takes a 64-byte base58 signature. Base58 is checked by decoding, not only by alphabet. `lastSeen` can't precede `firstSeen`. |
| `Amount` | `{ chain: "solana", asset: "SOL" or a mint address, units: bigint }`. `units` is lamports for SOL and the mint's base units for a token, never a float. Base joins `chain` with the EVM adapter (ADR-028), bringing 0x addresses and wei. `bigint` has no JSON form; the case-folder JSON Schema (BW-04-17) fixes its wire encoding. |
| `Hypothesis` | `{ id, text, status: open, supported or rejected, confidence 0 to 1, supports[], contradicts[] }` |
| `Note` | `{ path, title, body, frontmatter }`. `path` is relative to the case folder, with forward slashes and no `.` or `..` segments. |
| `AgentRun` | `{ id, run, tool, start, end, cost: { credits ≥ 0, usd ≥ 0 or null }, result: ok, cached, error, timeout or refused, reason?, receipts[], producedIds[], request, response? }`. `end` can't precede `start`, and an error, a timeout or a refusal needs its `reason`. |

Timestamps are ISO 8601 with a time zone, so any two compare.

## Changes made

- `Case` gains `revision`. ADR-021 is amended in the same commit, as its "Consequences" require.
- Synthetic fixture `synthetic-launch`, generated with random keys and signatures, in X's layout. It covers all three levels, a missing citation, a repeated citation, a claim with no citations, a correction and a record without an excerpt. No real case data.
- The fixture folder is excluded from Biome, and its `.gitattributes` marks the files `-text`: the hash pins their exact bytes, so neither the formatter nor Git's line-ending conversion may touch them.
