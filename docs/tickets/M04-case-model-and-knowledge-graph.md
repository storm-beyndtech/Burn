# M04 · Case model and knowledge graph

Framework-free case model and the knowledge graph: the typed index that is the system brain (extractors, worker build, incremental updates, query API, unresolved links), seeded real-shape fixtures, the prepared-case v2 import (ADR-021), the `packages/sources` package for I/O adapters (ADR-022), and the case-format JSON Schema shared with the Rust core (ADR-025).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-04-01 · case-model package skeleton

- **Goal:** Framework-free package with a lint rule banning React and DOM imports.
- **Files touched:** `packages/case-model/**`, including `packages/case-model/package.json` (zod and graphology, the two libraries the package may use)
- **Depends on:** M1
- **Acceptance:** Importing `react` in case-model fails lint. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-04-02 · Case schemas

- **Goal:** zod schemas for the types in ADR-021: Case, Observation, Receipt and Claim map from prepared-case v2 (BURN-CASE-FORMAT.md); Entity (wallet, token, tx, program), Hypothesis, Note and AgentRun are new and defined in ADR-021. `importPreparedCaseV2()` converts a v2 case into these types.
- **Files touched:** `packages/case-model/src/schema/*.ts`, `packages/case-model/src/import/prepared-case-v2.ts`, `packages/case-model/src/index.ts`, `packages/case-model/test/*.test.ts`, `packages/case-model/test/fixtures/prepared-case-v2/**`, `biome.json`
- **Depends on:** BW-04-01
- **Acceptance:** Round-trip tests on fixture files; a synthetic prepared-case v2 file imports with checksums and citations intact; amounts are bigint lamports; addresses validated as base58; the field mapping is recorded in `docs/intake/case-format.md`. Plus the Definition of Done.
- **Out of scope:** UI
- **Estimate:** M

### BW-04-03 · Port preview models

- **Goal:** Move case-model.ts, workspace-model.ts, lineage.ts and case-contract.test.ts (`lib/investigation/`), workstation-view.ts (`lib/cases/`) and workspace-model.test.ts (`tests/lib/`) from rugburn-client. Tests go in `test/`: the boundary rule keeps vitest out of `src/`.
- **Files touched:** `packages/case-model/src/model/*`, `packages/case-model/test/{case-contract,workspace-model}.test.ts`, `packages/case-model/test/fixtures/*.json`
- **Depends on:** BW-04-02
- **Acceptance:** Ported tests pass with only these changes: imports (including dropping Next `server-only`), and the real-case JSON fixtures swapped for synthetic fixtures with the case-specific assertions rewritten to match them. Every swap and rewritten assertion is listed in `docs/intake/preview-evidence-contract.md`; no real case data enters the repo; no React imports. Plus the Definition of Done.
- **Out of scope:** Refactoring the logic
- **Estimate:** M

### BW-04-04 · CaseSource and FixtureSource

- **Goal:** `CaseSource` interface (list, read, watch) and the bundled fixture implementation. `write` and `rename` are added in M11 (BW-11-02).
- **Files touched:** `packages/case-model/src/sources/{CaseSource,FixtureSource,contract}.ts`, `packages/case-model/test/case-source.test.ts`, `packages/case-model/src/index.ts`
- **Depends on:** BW-04-02
- **Acceptance:** Contract test suite any source must pass; FixtureSource passes it. Plus the Definition of Done.
- **Out of scope:** FolderSource (M16), ApiSource (M11), write/rename (M11)
- **Estimate:** S

### BW-04-05 · Fixture generator

- **Goal:** Seeded generator producing a launch-desk-shaped case at real scale.
- **Files touched:** `packages/fixtures/scripts/generate.ts`, `packages/fixtures/README.md`, `packages/fixtures/package.json`, `packages/fixtures/tsconfig.json`, `packages/fixtures/test/*.test.ts`, `package.json`, `biome.json`, `.github/workflows/ci.yml`
- **Depends on:** BW-04-02
- **Acceptance:** `pnpm fixtures:gen --seed 1` is byte-identical across runs; shape matches 08-guardrails; output gitignored, CI regenerates. Plus the Definition of Done.
- **Out of scope:** Real case data
- **Estimate:** M

### BW-04-06 · Worst-case fixture

- **Goal:** Long names, empty folders, 10k-row CSV, missing receipts, contradictory observations.
- **Files touched:** `packages/fixtures/scripts/{generate,worst-case,cli}.ts`, `packages/fixtures/{package.json,tsconfig.json,README.md}`, `packages/fixtures/test/*.test.ts`
- **Depends on:** BW-04-05
- **Acceptance:** Generated and used by at least one screenshot test per viewer later. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-04-07 · Port folder and draft state machines (pure part)

- **Goal:** Bring the case-draft machine and the pure transitions of the folder machine (and their tests) from the fork's `packages/app/src/burn/`. All browser filesystem types and I/O move out to BW-04-09; the machine takes plain inputs and returns the next state plus effects to run.
- **Files touched:** `packages/case-model/src/machines/*`, `packages/case-model/test/{folder-machine,case-draft-machine}.test.ts`
- **Depends on:** BW-04-02
- **Acceptance:** Ported tests pass under Vitest; stale-read protection, disposal and export-only-after-preview are covered; no Solid, DOM or `FileSystem*Handle` types in case-model (lint); provenance recorded in `docs/intake/folder-draft-machines.md`. Plus the Definition of Done.
- **Out of scope:** Folder UI; browser I/O
- **Estimate:** S

### BW-04-08 · packages/sources skeleton

- **Goal:** New `@burn/sources` package for I/O adapters (browser filesystem, API). It may import case-model; case-model never imports it (ADR-022).
- **Files touched:** `packages/sources/**` (`packages/sources/package.json`, tsconfig, `src/index.ts`), `packages/config/depcruise.cjs`
- **Depends on:** BW-04-01
- **Acceptance:** Importing `@burn/sources` from case-model fails lint; the package builds and typechecks empty. Plus the Definition of Done.
- **Out of scope:** Any adapter
- **Estimate:** XS

### BW-04-09 · Browser folder adapter

- **Goal:** Run the folder machine's effects with the File System Access API: pick, read, permission checks, disposal.
- **Files touched:** `packages/sources/src/folder/*`, `packages/sources/src/index.ts`, `packages/sources/tsconfig.json`, `packages/case-model/src/index.ts`
- **Depends on:** BW-04-07, BW-04-08
- **Acceptance:** New tests run `readFolderEntry` against a fake handle (the fork has no I/O tests to port); the machine's pure tests still pass without it. Plus the Definition of Done.
- **Out of scope:** FolderSource as a CaseSource (M16)
- **Estimate:** S

### BW-04-10 · Knowledge-graph types

- **Goal:** Typed node and edge model: node kinds note, wallet, token, tx, program, observation, hypothesis, receipt, claim, unresolved; edge kinds wikilink, funds, signs-for, cites, supports, contradicts, derived-from; every edge carries `confidence` (0–1), `tier` (observed/derived/hypothesis), `firstSeen`, `lastSeen`, `source` (file + position).
- **Files touched:** `packages/case-model/src/graph/types.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/test/graph-types.test.ts`
- **Depends on:** BW-04-02
- **Acceptance:** Type tests reject an edge without tier or confidence; README lists every kind with one example. Plus the Definition of Done.
- **Out of scope:** Rendering
- **Estimate:** S

### BW-04-11 · Extractors

- **Goal:** Pure functions turning parsed case files into nodes and edges: wikilinks and claims from notes, funds and signs-for from transfers, cites from receipts, supports/contradicts/derived-from from observations and hypotheses.
- **Files touched:** `packages/case-model/src/graph/extract/*.ts`, `packages/case-model/src/links/parse.ts`, `packages/case-model/src/index.ts`, `packages/case-model/test/extract-*.test.ts`, `packages/fixtures/scripts/generate.ts`, `packages/fixtures/README.md`, `packages/fixtures/test/*.test.ts`, `packages/fixtures/test/__golden__/*`
- **Depends on:** BW-04-10
- **Acceptance:** Each extractor has golden tests on the launch-desk fixture; every edge has a `source` pointing at a file and position. Plus the Definition of Done.
- **Out of scope:** Remark rendering of wikilinks (M9)
- **Estimate:** M

### BW-04-12 · Index build

- **Goal:** Build the full index from a CaseSource in a worker (graphology `MultiDirectedGraph` plus adjacency maps by kind).
- **Files touched:** `packages/case-model/src/graph/index.ts`, `packages/case-model/src/graph/index.worker.ts`, `packages/case-model/src/graph/extract/*.ts`, `packages/case-model/src/schema/chain.ts`, `packages/case-model/src/index.ts`, `packages/case-model/package.json`, `packages/case-model/test/graph-index.test.ts`, `packages/fixtures/test/*.test.ts`, `packages/fixtures/{package.json,vitest.config.ts,vitest.browser.config.ts}`, `package.json`, `turbo.json`, `.github/workflows/ci.yml`
- **Depends on:** BW-04-11, BW-04-04
- **Acceptance:** Launch-desk fixture builds within the budget in 08-guardrails; main thread never blocks > 50ms; deterministic output for the same input. Plus the Definition of Done.
- **Out of scope:** Persisting the index to disk
- **Estimate:** M

### BW-04-13 · Incremental indexer

- **Goal:** Apply `watch()` events (add, change, remove) by re-extracting only the changed file and diffing its nodes and edges.
- **Files touched:** `packages/case-model/src/graph/incremental.ts`, `packages/case-model/src/graph/index.ts` (the rules both builds share), `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/test/incremental.test.ts`, `packages/fixtures/test/incremental.test.ts`
- **Depends on:** BW-04-12
- **Acceptance:** Changing one note updates the index within the budget; full rebuild and incremental produce identical graphs (property test over random edits). Plus the Definition of Done.
- **Out of scope:** FolderSource polling (M16)
- **Estimate:** M

### BW-04-14 · Query API

- **Goal:** `neighbours(id, {depth, kinds, tiers, minConfidence, timeWindow})`, `path(a, b)`, `byKind`, `search(text)`, `backlinks(id)`, `subscribe(query, cb)` for live results.
- **Files touched:** `packages/case-model/src/graph/query.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/test/query.test.ts`, `packages/fixtures/test/query.test.ts`
- **Depends on:** BW-04-12
- **Acceptance:** Depth-2 neighbourhood within budget; `subscribe` fires once per relevant change, not per file; tests for every filter. Plus the Definition of Done.
- **Out of scope:** A query language (M11 adds saved JSON queries on top)
- **Estimate:** M

### BW-04-15 · Unresolved links

- **Goal:** Wikilinks that point at nothing become `unresolved` placeholder nodes with their sources, and resolve automatically when the target appears. A citation to an observation the case doesn't hold is a `missing` citation (BW-04-21), and a chain read that fails belongs to `burn verify` (M5): three different gaps, never merged into one.
- **Files touched:** `packages/case-model/src/graph/unresolved.ts`, `packages/case-model/src/graph/query.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/test/unresolved.test.ts`, `packages/case-model/test/query.test.ts`
- **Depends on:** BW-04-13, BW-04-14
- **Acceptance:** Creating the target file turns the placeholder into the real node and keeps all edges; `unresolved()` lists them with source positions; tests cover a target appearing, going and coming back, and a name two things share. Plus the Definition of Done.
- **Out of scope:** UI for them (Unresolved view, M9)
- **Estimate:** S

### BW-04-16 · Index benchmarks

- **Goal:** Benchmarks for full build, incremental update and queries on the launch-desk and a synthetic 50k-node case, run in CI. The query runs include a hub, an ordinary node, removing a source file, and an uncapped depth-2 neighbourhood from the desk wallet, so a display cap can't hide slow analysis.
- **Files touched:** `packages/case-model/bench/*.bench.ts`, `packages/case-model/bench/README.md`, `packages/case-model/package.json`, `.github/workflows/perf.yml`
- **Depends on:** BW-04-14, BW-04-22
- **Acceptance:** Numbers posted as an artifact; > 10% regression fails. Plus the Definition of Done.
- **Out of scope:** UI perf (M6, M6)
- **Estimate:** S

### BW-04-17 · Case-format JSON Schema

- **Goal:** One JSON Schema for the case folder (ADR-020, ADR-021), checked in. The zod schemas are tested against it now, and the Rust core is tested against it in M5.
- **Files touched:** `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/schema-conformance.test.ts`, `packages/case-model/src/schema/*.ts`, `packages/case-model/src/index.ts`, `packages/case-model/package.json`, `biome.json`
- **Depends on:** BW-04-02
- **Acceptance:** Every fixture validates; zod and the JSON Schema agree on a generated fixture set in both directions; a field present in one and not the other fails the test. Plus the Definition of Done.
- **Out of scope:** Rust code
- **Estimate:** M

### BW-04-18 · Real-case conformance check

- **Goal:** A local tool that runs the extractors and the index over a real case folder and reports counts only: files read and skipped by type, records recognised and rejected (with why), tables recognised, links resolved and unresolved, problems. It runs on Storm's machine against his vaults and never writes case data into the repo or its output. Do this before BW-04-13.
- **Files touched:** `tools/conformance/*`, `package.json`
- **Depends on:** BW-04-12
- **Acceptance:** `pnpm conformance <folder>` prints the report and exits 0; the report contains counts and field names only, no addresses, ids, text or amounts (tested on the worst-case fixture); a run on KYLIE, Farm B and Rain is summarised in the PR without case data. Plus the Definition of Done.
- **Out of scope:** Fixing what it finds (BW-04-19)
- **Estimate:** S

### BW-04-19 · Extractors for real case conventions

- **Goal:** Read what real vaults contain (ADR-031): `evidence_state` as the evidence tier, confidence as the words `high`, `medium` and `low`, `type: transaction` notes (signature, from and to wallets, fee payer, signers), the real transfer tables (`from_address`/`to_address` with `lamports`, `source`/`target` with `sol`, and wallet-history exports with `From`/`To`/`Amount`), and plain-text mentions of record ids, wallet labels, addresses and note titles as links marked as mentions.
- **Files touched:** `packages/case-model/src/graph/**`, `packages/case-model/src/links/*.ts`, `packages/case-model/src/schema/*.ts`, `packages/case-model/src/index.ts`, `packages/case-model/test/*.test.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/fixtures/test/**`
- **Depends on:** BW-04-18
- **Acceptance:** The conformance report on KYLIE, Farm B and Rain shows every observation and transaction note and every transfer table read, or each gap named with its reason; SOL decimals convert to exact lamports; confidence words survive unchanged; mention links are told apart from written `[[links]]`. Plus the Definition of Done.
- **Out of scope:** JSON data files (a later ticket once their formats are listed)
- **Estimate:** M

### BW-04-20 · Fixture mirrors real conventions

- **Goal:** The launch-desk and worst-case generators write the conventions real vaults use (ADR-031), alongside Burn's own (claim blocks, `[[links]]`), so the synthetic cases exercise what real ones contain.
- **Files touched:** `packages/fixtures/scripts/*.ts`, `packages/fixtures/README.md`, `packages/fixtures/test/**`
- **Depends on:** BW-04-19
- **Acceptance:** The conformance report on the launch-desk fixture reads the same kinds of things as on the real cases; golden files updated in the same commit. Plus the Definition of Done.
- **Out of scope:** Real case data
- **Estimate:** S

### BW-04-21 · Citations, not receipts

- **Goal:** Name ADR-021's claim-to-observation link a `Citation`, as ADR-031 decided, so "receipt" means only ADR-025's chain read before M5 builds one. The import result's `receipts` become `citations`, keeping their order, repeats and `missing` status.
- **Files touched:** `packages/case-model/src/schema/case.ts`, `packages/case-model/src/import/prepared-case-v2.ts`, `packages/case-model/src/index.ts`, `packages/case-model/schema/case-format.schema.json`, `packages/case-model/test/prepared-case-v2.test.ts`, `packages/case-model/test/case-draft-machine.test.ts`, `packages/case-model/test/schema-conformance.test.ts`
- **Depends on:** BW-04-02, BW-04-17
- **Acceptance:** No `Receipt` type or `receipts` field is left for the claim link in `packages/case-model/src`; repeated and missing citations survive the import in order; a v2 case still exports byte for byte; the JSON Schema and zod still agree. Nothing outside case-model reads the old names yet, so no alias is kept. Plus the Definition of Done.
- **Out of scope:** Chain receipts (M5); the graph's `receipt` node, which is already a chain read
- **Estimate:** S

### BW-04-22 · Payer, signer and cosigner roles

- **Goal:** Replace `signs-for` with what the source says (ADR-031, amended 2026-12-17): `pays-fee-for` from a fee payer to its transaction, `signs` from each listed signer to its transaction, and `cosigns` from a table's `cosign` row, wallet to wallet as the row states it. A fee payer who pays for several wallets' transactions no longer reads as linked to those wallets, and funds totals and funds-only paths count `funds` edges only.
- **Files touched:** `packages/case-model/src/graph/*.ts`, `packages/case-model/src/graph/extract/*.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/index.ts`, `packages/case-model/test/*.test.ts`, `packages/fixtures/README.md`, `packages/fixtures/scripts/*.ts`, `packages/fixtures/test/**`
- **Depends on:** BW-04-14, BW-04-20
- **Acceptance:** A transaction note and a table give the same roles for the same transaction, one edge per transaction, role and wallet; one payer for several senders gives one `pays-fee-for` edge per transaction and no edge between wallets; a payer who is also the sender keeps the role; a fee payer with no transaction is reported; the incremental index still equals a rebuild; time windows apply to the new kinds; golden files regenerated in the same commit; the build, update, query and memory budgets still hold. Plus the Definition of Done.
- **Out of scope:** Decoding transactions from RPC (M5); drawing the roles (M6)
- **Estimate:** L
