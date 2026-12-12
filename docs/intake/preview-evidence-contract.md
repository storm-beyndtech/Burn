# Intake: preview models and the evidence contract

- **Ticket:** BW-04-03 (port preview models)
- **Sources:** rugburn-client at `33d4a494e63102994a26e6a3d89f3afa01974691` (the pinned replay, clean working tree for these paths):

  | File | SHA-256 |
  |---|---|
  | `lib/investigation/case-model.ts` | `920a1bd0303b9390105c623e59b4770e6432a9cc7aed30bf2b56b63ef6fe89ef` |
  | `lib/investigation/workspace-model.ts` | `646333a0698148c3fb221526b03745418df45938edbffe131177cc82acdde105` |
  | `lib/investigation/lineage.ts` | `3db6e63522387288583bcb4574b3e37dc5be1f2fdc083e02249772069a3706bd` |
  | `lib/investigation/case-contract.test.ts` | `431ab1043e51f1b7fc52bd4f99a990fb7acc2f46af9bf43df85c559ba9e67083` |
  | `lib/cases/workstation-view.ts` | `2a85c39fc7a710f3f244417aa2a81d3c6dc44ae0ee833788e667936f831cb824` |
  | `tests/lib/workspace-model.test.ts` | (hash recorded at copy) |

  The ticket names `workstation-view.ts` beside the others, but in rugburn-client it lives in `lib/cases/`, not `lib/investigation/`.
- **Purpose:** The replay's investigation record (`InvestigationCase`: sources with lineage, entities, relations, observations, hypotheses, threads, corrections, disputes, events), its lineage rule for corroboration, the V2 selection model and the workstation lens. They're the reference the case graph and the views port against (ADR-027).
- **Provenance and licence:** rugburn-client is Storm's own code and becomes Apache-2.0 as it enters (ADR-024). No third-party code is in these files. No NOTICE.md entry.
- **Destination:** `packages/case-model/src/model/` for the four sources; `packages/case-model/test/` for the two tests (the `case-model-pure` boundary rule keeps vitest out of `src/`); synthetic fixtures in `packages/case-model/test/fixtures/`.
- **Permitted changes (ticket acceptance):**
  - imports: `@/lib/investigation/case-model` becomes `./case-model`, and `import "server-only"` (Next) is dropped from `workstation-view.ts`;
  - the real-case JSON fixtures (`lib/cases/kylie-2026-001/case-data.json`, `lib/cases/rain-2026-001/case-data.json`) are swapped for synthetic ones, and the case-specific assertions are rewritten to match them (each listed below);
  - formatting by Biome (whitespace and line breaks only);
  - type-only changes the stricter compiler options need (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), such as non-null assertions, each listed under "Changes made", with no change to what the code does (Storm, 2026-12-12).

  Nothing else in the logic changes (the ticket's "Out of scope: refactoring the logic").
- **Approval:** Storm approved this note, the type-only changes and bringing in `workspace-model.test.ts` with a synthetic presentation fixture on 2026-12-12.

## Fixture swaps (planned)

No real case data enters the repo. The two real cases are replaced by two synthetic cases of the same shape, one per domain. They're generated with random base58 keys and signatures, with real-sized slots, block times and lamport values. Source ids that name a method rather than a case fact (`block-sweep`, `rpc-flow-edges`, `sibling-termini`, `proceeds-bridge`) are kept so that the lineage assertions read the same.

| Real fixture | Synthetic replacement | Shape kept |
|---|---|---|
| `kylie-2026-001/case-data.json` (market-operator, 1,145 entities, 1,708 relations) | `test/fixtures/market-operator-case.json` | every field the real file uses on every record type; providers `helius`, `dune` and one acquired source with no recorded provider; derived and recorded sources; all six scopes; origin, dispensers, relays, deployer, termini, exit hub and exit wallets, so `buildWorkstationView` can run on it |
| `rain-2026-001/case-data.json` (financial-exploit, 16 entities, 20 relations) | `test/fixtures/financial-exploit-case.json` | `amount` as integer strings with decimals and asset, `count`, `via`, a per-entity `chain`; providers `helius`, `blockscout`, `blockaid`, `debridge`; scopes funding, drain, exit, bridge and mixer; no `victim` entity |

## Assertions to rewrite (planned)

| Test | Real-case assertion | Rewritten to |
|---|---|---|
| independence: two reads of one provider | finds a KYLIE relation citing `block-sweep` and `rpc-flow-edges`; roots `{helius}` | same, on the synthetic market-operator case |
| independence: different providers | the Rain Tornado (mixer) relation rests on Blockscout and Blockaid; `proceeds-bridge` traces to `{debridge, helius}` | same ids and providers, on the synthetic financial-exploit case; "Tornado" leaves the test name |
| case regressions: market-operator | "KYLIE keeps the deployer's ten direct funders (C02)": `funders.size` is 10 | the synthetic case's own funder count, named after the synthetic case |
| case regressions: financial-exploit | four deployments drained, 2,714 withdrawals, 1,118,596.99 total, bridge ≥ mixer, no victims | the synthetic case's own drained deployments, withdrawal count and total; bridge ≥ mixer and no victims kept as written |

The final list is filled in under "Changes made" after the copy.

## Not brought in

| Item | Why |
|---|---|
| `lib/cases/kylie-2026-001/case-data.json`, `lib/cases/rain-2026-001/case-data.json` | real case data |
| `lib/investigation/kylie-presentation-fixture.ts` | it summarises the real case. `workspace-model.test.ts` comes over with a synthetic presentation fixture of the same shape in its place. |
| The views that call `buildWorkstationView` (`app/casefiles/kylie-2026-001/case/*`, `figures/plate-tools/map-svg.mjs`) | views port in later milestones |

## Issues found before the copy

1. **Strict compiler options.** Resolved: type-only changes are allowed (Storm, 2026-12-12). Burn's base tsconfig has `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. rugburn-client has only `strict`. `workstation-view.ts` indexes arrays freely (`ids[row]`, `beats[index]`, `edges[edges.length - 1]`), so it won't type-check unchanged. The acceptance allows only import changes to the ported tests and says nothing about type-only changes to the sources. Options: allow type-only changes (non-null assertions, no logic change), each listed here; or relax the two options for `src/model/` alone. Storm decides.
2. **`workstation-view.ts` is a KYLIE lens.** It hard-codes KYLIE's ids (`HYP-001`–`HYP-003`, `T-2` and its "astra" label rule, `C-1`–`C-4`, `D-1`–`D-4`, `E-4`) and assumes exactly one origin, one deployer and one exit hub. It contains no case data, but a synthetic case only lights those items if it reuses the ids. Porting it unchanged is what the ticket asks. Generalising it belongs to the view tickets.
3. **Lamports are numbers here.** `CaseRelation.lamports?: number` conflicts with ADR-021's bigint lamports (BW-04-02's `Amount`). `amount.raw` is already an exact integer string. Unchanged in the port (no logic refactor); the conflict is for the graph-types ticket (BW-04-10) to settle.
4. **Two `EvidenceLevel`s.** `case-model.ts` and `workspace-model.ts` each declare it, and BW-04-02 has `Tier` with the same values. Nothing is exported from the package barrel in this ticket, so they don't collide yet.
5. **`workspace-model.ts` would arrive untested.** Resolved: its test comes over with a synthetic presentation fixture (Storm, 2026-12-12).
6. **The test can't live in `src/model/`.** The `case-model-pure` boundary rule refuses any import other than zod and graphology under `packages/case-model/src`, test files included, so `case-contract.test.ts` (which imports vitest) fails `pnpm lint:boundaries` there. BW-04-04 met the same rule and moved its contract test to `test/`. Resolved: the ticket now puts both tests in `test/`.
