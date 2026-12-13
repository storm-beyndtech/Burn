# @burn/fixtures

Seeded generators for the real-shape fixtures in [08-guardrails](../../docs/08-guardrails.md#fixtures-real-shape-never-tidy). Nothing here comes from a real case. Every address, signature, amount and name is drawn from a seed, so a fixture can be rebuilt anywhere and never holds private data.

## The launch-desk fixture

```sh
pnpm fixtures:gen --seed 1
```

This writes `packages/fixtures/generated/launch-desk/`, replacing what was there. The folder is gitignored, and CI regenerates it before `pnpm check`. The same seed gives the same bytes on every run; the test in `test/generate.test.ts` checks that, and the shape below.

The layout follows a real launch-desk investigation vault: numbered case notes, one note per wallet, observation notes with claim blocks, and derived data with a manifest.

| Path                                                | What it holds                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `00_CASE.md` … `03_ANALYST_LOG.md`                  | Case frontmatter (`case_id`, `status`, `chain`, `seed`), the timeline, hypotheses and the analyst log, with `[[wikilinks]]`                                                                                                                                                                           |
| `entities/wallets/WAL-001.md` … `WAL-076.md`        | The 76 desk wallets: hub `WAL-001`, 24 creators, 6 sinks, the rest desk. Frontmatter: `type`, `id`, `address`, `public_label`, `classification`, `evidence_state`, `first_funder`, `first_seen`                                                                                                       |
| `entities/intermediaries/INT-001.md` … `INT-350.md` | The 350 loaders, same frontmatter                                                                                                                                                                                                                                                                     |
| `observations/OBS-001.md` … `OBS-040.md`            | Observations with `tier`, `related_wallets` and, for every tenth one, `contradicts`. Each has one claim block, `> [!claim tier confidence] …` ending `^clm-nnn`, whose receipts are `[[signature]]` wikilinks. About one receipt in ten names a transaction the case doesn't hold (a missing receipt) |
| `data/derived/entity_index.csv`                     | `id,public_label,address,group` for all 1,826 wallets (`desk`, `loader`, `cosigned`)                                                                                                                                                                                                                  |
| `data/derived/transfers.csv`                        | One row per transfer leg: `signature,slot,block_time,source,target,kind,lamports,fee_payer`. About 22,000 transactions with 1 to 12 legs each (about 99,000 rows). Lamports are integers from 5,000 (0.000005 SOL) to 7,000,000,000,000 (7,000 SOL)                                                   |
| `data/derived/funder_map.json`                      | First funders per address; at least 30 addresses have two (duplicate funders)                                                                                                                                                                                                                         |
| `data/derived/desk_coins.json`                      | 120 tokens with mint, creator, creation time, slot and signature                                                                                                                                                                                                                                      |
| `data/derived/hub.json`                             | The hub's flows with each desk wallet, as lamport strings                                                                                                                                                                                                                                             |
| `data/raw/MANIFEST.sha256`                          | SHA-256 of every derived file                                                                                                                                                                                                                                                                         |
| `queries/dune/*.sql`                                | One saved query                                                                                                                                                                                                                                                                                       |
| `agent-runs.jsonl`                                  | 2,000 lines, each a valid `AgentRun` (ADR-021)                                                                                                                                                                                                                                                        |

The window is five months, 2026-06-01 to 2026-11-01 UTC. Co-signed wallets' moves are mostly paid for by a desk wallet (`fee_payer` differs from `source`), which is what the knowledge graph's `signs-for` edge reads. With one node per transaction, wallet, token and note, the case comes to about 25,000 nodes and about 120,000 edges, the scale of the index budgets.

`generateLaunchDesk(seed)` returns the files without touching the disk, for tests that want the fixture in memory, for example through `FixtureSource`.

The worst-case fixture comes in BW-04-06.
