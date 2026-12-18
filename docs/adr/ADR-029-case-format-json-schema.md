# ADR-029: The case-format JSON Schema is generated from zod and checked with ajv

- **Status:** accepted
- **Date:** 2026-12-13
- **Deciders:** Storm (Victor Nwachukwu)

## Context
BW-04-17 checks in one JSON Schema for the case folder's JSON files, so the TypeScript side (zod, ADR-013) and the Rust core (ADR-025, from M5) are held to the same contract. Two questions come with it. First, the test has to validate documents against the JSON Schema, and nothing in the repo can: zod reads only its own schemas, and writing a validator by hand would be a second, untested implementation of the contract. Second, JSON has no integer type wider than 2^53, so amounts held as `bigint` in memory (ADR-021, ADR-028) need a written form in the files.

## Decision
- **The JSON Schema is generated, not hand-written.** zod's own `toJSONSchema` (zod 4.6.7, already a dependency) produces `packages/case-model/schema/case-format.schema.json` (JSON Schema 2020-12), one `$defs` entry per file format. The conformance test keeps it as a Vitest file snapshot, so a field in zod and not in the file, or the other way round, fails the test, and `vitest -u` regenerates it.
- **ajv validates against it in tests.** `ajv` 8.20.0 (MIT) is a dev dependency of `@burn/case-model`, pinned exactly. It runs only in tests, never in the app.
- **Amounts are written as decimal integer strings.** An amount in a file is `{ chain, asset, units: "412083119207" }`: base units, no sign, no leading zeros. It is a `bigint` in memory, as the replay's `amount.raw` already is. `AmountRecord` is the zod codec between the two.
- **Rules JSON Schema can't express stay in zod and are listed.** zod rules are written as patterns where JSON Schema can follow them (non-blank text, relative paths, base58 alphabets). The rest are named in the schema's description and in the test, and the test proves they are the only places the two disagree:
  - base58 decoding to exactly 32 or 64 bytes;
  - unique record and claim ids;
  - sightings and run times in order.

## Alternatives considered
- A hand-written JSON Schema: drifts from zod unless a test compares them, and then the test is the generator.
- A hand-written validator for the tests: a second implementation of JSON Schema with no tests of its own.
- `@cfworker/json-schema` or `@exodus/schemasafe`: smaller, but less used and with fewer 2020-12 tests than ajv; ajv is the reference most Rust and JS JSON Schema suites test against.
- Amounts as JSON numbers: lose precision above 2^53 lamports, which real balances and u64 fields reach.

## Consequences
- **Easier:** one contract, generated from the code that enforces it; the Rust core's tests in M5 read the same file. Changing a case type now changes the checked-in schema in the same commit, visibly.
- **Harder:** every rule has to be written as a pattern if it should reach the Rust side; the listed zod-only rules need Rust tests of their own in M5.
- **To watch:** zod's `toJSONSchema` output can change between zod releases. A zod upgrade then shows up as a schema diff, which is the point, but it needs reading, not just re-snapshotting.

## Amended by ADR-042 (2026-12-18)
The schema's description gains a second list, rules about files, which neither zod nor JSON Schema can check: a receipt's `digest`, `requestKey` and `rawDigest` match its files, and a receipt file is named by its digest. The Rust core checks both when it reads a receipt back, and the case-model test of the writer's folder checks them too.
