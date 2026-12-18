# ADR-032: Identity and coverage for evidence-bearing answers

- **Status:** accepted 2026-12-18
- **Date:** 2026-12-18
- **Deciders:** Storm (Victor Nwachukwu)

## Context
A finding someone else can reproduce needs three things the case model doesn't give yet.

- **References that survive edits.** ADR-031's graph ids are built from file paths, so renaming a note breaks every citation of it.
- **Transfers that stay distinct.** A signature alone can't tell two identical legs in one transaction apart.
- **A stated population.** A provider can leave activity out, pages can stop early, and a view can cap what it draws.

ADR-031 matches identical transfer rows by signature, endpoints, asset, amount and occurrence, and lets the first file win. That's a useful fallback, but it can't sort out partial or reordered exports of two identical transfers.

The M4 review (2026-12-17) drafted these rules as ADR-032, and BW-05-11 to BW-05-14 wait on them (ADR-040). This ADR writes the draft out in full. The detail comes from the review's notes B, C and "Acquisition and query boundaries" (`reference/architecture-drafts/REVIEW-AND-HISTORY-PROPOSAL.md`).

## Decision

### 1. Identity at the right level

| Object | Stable key | What can change without changing the key |
| --- | --- | --- |
| Chain transaction | chain + network identity + signature | labels, provider, the file it was read from |
| Decoded transfer | transaction key + outer instruction index + inner index (or a top-level marker) + the decoder's leg ordinal | sightings, presentation, decoder revision |
| Imported assertion (a row or block someone wrote) | digest of the evidence file + row or block locator + parsing contract version | which decoded event it's attached to |
| Case record (a note, observation, hypothesis) | case namespace + durable record id (`OBS-001`) | path, line, label, wording |
| Cited revision | record id + content digest + source snapshot | newer revisions sit beside it |

- **Graph ids:** ADR-031's path-based ids stay as local lookup handles. They're never written out as the only durable citation.
- **Network:** a legacy folder that names no network gets an explicit `unknown` scope, kept apart per case. Burn never infers mainnet from base58.
  - One index holds one declared network, and mixing sources is a diagnostic.
  - Before mixed networks are allowed, wallet and transaction lookups are qualified by network everywhere.
- **Decoder changes:** a decoder that changes a leg's meaning or ordinal needs an explicit supersession mapping, or the old reference becomes an unresolved assertion. An old reference is never silently pointed at a new target.
- **Token transfers:** the original token account, mint and token program are kept.
- **Ownership:** a wallet's owner is recorded only with evidence at the relevant slot, never back-dated from a current owner lookup.

### 2. Repeated transfers without invented precision
1. **Exact locators win.** Distinct locators keep identical amounts as two transfers. The same locator with different values is a conflict that shows both sources, never "first file wins".
2. **ADR-031's matching becomes the fallback** for files with no instruction position, and it groups assertions provisionally:
   - every sighting is kept, including the losing file and row;
   - one source is primary, for navigation only;
   - a diagnostic says when it can't tell how many transfers there were;
   - an ambiguous group is left out of exact totals, or comes with a stated bound and its assumptions.
3. **Decoded records attach an assertion only when the match is unique.** Alternatives stay unresolved. Deleting the winning source changes navigation, never the identity of a pinned event.
4. **Source references live inside the existing incremental index,** not in a parallel store. A full rebuild and an incremental update must agree after files are reordered, removed and reintroduced.

### 3. Coverage on evidence answers
- **`CoverageRecord/v1`,** one per dataset or request series, records:
  - method and network, and a sanitised provider identifier;
  - account scope, including the token-account policy;
  - start and end bounds, as half-open intervals with their unit;
  - commitment and the pagination outcome;
  - decoder and version, counts by reason, and references to the source receipts;
  - capture time and slot watermark, when available.

  Time bounds with no reliable slot mapping stay time bounds. Credentials, and cursors that contain secrets, are never stored.
- **Limitations are reported by phase, never folded into one "complete" flag:**
  - acquisition: pruned history, a stalled cursor, a budget reached;
  - decode: an unknown program, missing decimals;
  - resolution: conflicting locators, missing citations;
  - query: an unknown time, or confidence that can't be compared, left out;
  - presentation: a capped view.
- **Unknown is the default.** A case or export that doesn't say what it covered has unknown coverage. Finishing pagination proves only what that provider method and account policy listed.
- **Complete within scope** needs:
  - documented termination and boundaries;
  - no relevant unresolved gaps.

  A negative statement ("no transfer from A to B") needs a documented scope.
- **An evidence query** (for workflows, `burn verify` and agents, not for drawing) takes:
  - a snapshot, a predicate and allowed roles;
  - a completeness requirement and a budget.

  It returns matched ids, coverage references, exclusions by reason, whether it finished, and a digest of the inputs it evaluated. A computation that was cut short says partial or blocked. A display cap never changes an analytical answer, and a test pins that.

### 4. The sealed input manifest
A result names the files it was computed from in a versioned manifest:
- the case namespace and the declared network;
- the relative path, byte length and SHA-256 of each allowed file.

The manifest leaves out itself, caches, UI state and secrets. `burn verify` reports and findings pin it, so a verification report sits outside its own inputs.

## Alternatives considered
- A signature alone as transfer identity: loses legs, and two identical legs become one.
- File paths as durable references: they break on rename.
- One `complete` flag: it loses the reasons, and a capped view would read as complete.
- Keeping "first file wins": it silently picks one of two conflicting sources.

## Consequences
- **Easier:**
  - findings stay valid when notes move;
  - totals don't double-count or merge identical legs;
  - an agent or reviewer can see what a "no" answer covered.
- **Harder:**
  - more provenance has to fit the graph's performance budget (BW-04-14);
  - UI-only queries must stay light, so the evidence envelope is a separate API;
  - legacy folders show `unknown` coverage until someone states it.
- **Tickets:**
  - BW-05-11: durable record references;
  - BW-05-12: the sealed input manifest;
  - BW-05-13: exact transfer identity and every sighting;
  - BW-05-14: coverage on evidence answers.

  The adversarial case (BW-05-10) already holds a missing interval and two identical legs for them to test against.
- **Watch:** the size of sighting lists on hub wallets; decoder upgrades that renumber legs.
