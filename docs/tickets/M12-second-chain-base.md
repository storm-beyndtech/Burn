# M12 · Second chain: Base

The EVM adapter on the same ChainAdapter trait, Base first (ADR-028), with a confirmation benchmark and a parity test so one investigation flow, map and verify run work on Solana and Base.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-12-01 · Base confirmation benchmark

- **Goal:** Measure the calls Burn needs (history, receipts, logs, traces) on Base across public and low-cost providers, and record the results in ADR-028. Base stays the second chain unless a threshold in ADR-028 fails.
- **Files touched:** `tools/chain-bench/**`, `docs/adr/ADR-028-second-chain-base.md`
- **Depends on:** BW-05-05
- **Acceptance:** Results include latency, rate limits, history depth and cost per thousand calls for each provider; if Base misses a threshold, ADR-028 is amended with the measured alternative before BW-12-02 starts. Plus the Definition of Done.
- **Out of scope:** Building the adapter
- **Estimate:** S

### BW-12-02 · EVM adapter

- **Goal:** The EVM adapter on the same ChainAdapter trait, configured for Base (chain id 8453) first. The chain id is configuration, so Ethereum and BNB Chain later need configuration and tests, not a new adapter (ADR-028).
- **Files touched:** `crates/burn-chain-evm/**`, `Cargo.toml` (workspace member), `Cargo.lock`
- **Depends on:** BW-12-01, BW-05-03
- **Acceptance:** Recorded-response tests; receipts anchor to block hash with a stated finality rule; each dependency has an intake note. Plus the Definition of Done.
- **Out of scope:** Other EVM chains (configuration tickets after M12)
- **Estimate:** L

### BW-12-03 · Cross-chain parity

- **Goal:** One synthetic case per chain goes through fetch, verify, the map and the timeline with the same UI.
- **Files touched:** `crates/burn-core/tests/parity/**`, `apps/web/e2e/parity.spec.ts`
- **Depends on:** BW-12-02, BW-05-08, OperationMap (BW-06-C16), TimelineView (BW-06-C18)
- **Acceptance:** Both cases pass `burn verify`; the e2e test opens each and finds the same views populated. Plus the Definition of Done.
- **Out of scope:** Chain-specific views
- **Estimate:** M

### BW-12-04 · Imported EVM cases in the case model

- **Goal:** The case model holds Ethereum, Base and Optimism beside Solana, and imports a traced flow with every transaction hash kept (ADR-046).
- **Files touched:** `packages/case-model/{src,test,schema}/**`, `turbo.json`, `biome.json`, `.gitignore`
- **Depends on:** BW-04-12, BW-04-18
- **Acceptance:** One 0x address on two chains is two nodes; hex keys match whatever their case; base units are integers from the file to the edge; a synthetic flow case imports with no problems; the real case, when it is on the machine, gives the totals it states and the test says so when it is absent. Plus the Definition of Done.
- **Out of scope:** Fetching or verifying EVM transactions (BW-12-02)
- **Estimate:** L

### BW-12-05 · Stages, dust and statements in the views

- **Goal:** The map stands wallets in the columns a case gives, the map and the timeline keep dust apart from money, and the timeline has a lane for public statements (ADR-046).
- **Files touched:** `packages/viz/{src,test}/**`
- **Depends on:** BW-12-04, OperationMap (BW-06-C16), TimelineView (BW-06-C18), GraphView (BW-06-C14)
- **Acceptance:** A case with no stages, dust or statements is drawn as before; Play stays inside the shared time window; a statement never shows in the observations lane. Plus the Definition of Done.
- **Out of scope:** New views
- **Estimate:** L

### BW-12-06 · EVM transactions and statements in the Inspector

- **Goal:** The Inspector names a chain, a transaction hash, the part a case gives a wallet and who made a statement (ADR-046).
- **Files touched:** `packages/shell/src/views/Inspector/**`, `packages/viewers/src/ReceiptViewer/**`
- **Depends on:** BW-12-04, BW-09-07
- **Acceptance:** A 0x hash the case doesn't hold reads as a missing transaction, not an observation; a statement is never shown as observed. Plus the Definition of Done.
- **Out of scope:** Opening a block explorer
- **Estimate:** S

### BW-12-07 · Open a case from this machine, in development

- **Goal:** `/?case=NAME` opens `cases/NAME.json` in the dev server, over the time between its first and last milestone (ADR-046).
- **Files touched:** `apps/web/src/**`, `apps/web/vite.config.ts`
- **Depends on:** BW-12-05
- **Acceptance:** The production build has no local-case code and no case; a name can't be a path; the sample case opens as before. Plus the Definition of Done.
- **Out of scope:** Opening a folder (M16)
- **Estimate:** S

### BW-12-08 · What a source says of a transfer, a failure and a balance

- **Goal:** An imported flow keeps what its source says a transfer was (a bridge arrival, an unwrap, a native or internal transfer, several added up), its block, its index in the block and its nonce; keeps failed transactions on their sender's note, apart from the money; and holds the balances and complete ledgers a file states (ADR-050).
- **Files touched:** `packages/case-model/src/import/flow-case.ts`, `packages/case-model/src/graph/types.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/graph/extract/{transfers,note}.ts`, `packages/case-model/test/{flow-case,evm}.test.ts`
- **Depends on:** BW-12-04
- **Acceptance:** A file that says none of it imports to the same transfer table as before; a failed transaction is no transfer and no node; a cell that can't be read is reported and its transfer kept. Plus the Definition of Done.
- **Out of scope:** Reading any of it from a chain (BW-12-02)
- **Estimate:** S

### BW-12-09 · Patterns in transfers

- **Goal:** Six deterministic rules read repeated sizes, falling mixer deposits, cadence and cycles, overlapping depositors, forwarding and near-complete outflow off a case's EVM transfers, and the query API answers with them (ADR-050).
- **Files touched:** `packages/case-model/src/patterns/**`, `packages/case-model/src/index.ts`, `packages/case-model/src/graph/{query,incremental}.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/test/patterns.test.ts`
- **Depends on:** BW-12-08, BW-04-14
- **Acceptance:** Synthetic fixtures set off each rule; a single deposit, failed transactions, lookalike dust, unrelated wallets that share only a mixer (or a mixer and one rhythm), transfers on two chains and an unknown balance set off none; the same transfers in any order give the same findings; an incremental update drops the old ones. Plus the Definition of Done.
- **Out of scope:** Solana transfers; saying who owns or controls a wallet; merging wallets; a new index
- **Estimate:** L

### BW-12-10 · Patterns in the Inspector

- **Goal:** The Inspector lists what the rules find as derived claims, under each wallet they are about and each transaction they cite (ADR-050).
- **Files touched:** `packages/shell/src/views/Inspector/**`
- **Depends on:** BW-12-09, BW-09-09
- **Acceptance:** Written claims stay as they were and come first; each finding names its rule, cites every transaction it counted, counts one the case doesn't hold as missing and shows no confidence; pressing it goes to its first transaction. Plus the Definition of Done.
- **Out of scope:** Drawing a pattern on the map, the graph or the timeline
- **Estimate:** S

### BW-12-11 · Lookalikes set aside before the rules

- **Goal:** Transfers with a near-copy of an address a wallet has just dealt with are kept from every other pattern rule, and a finding says which, how many and why. Money sent to a near-copy still counts (ADR-051).
- **Files touched:** `packages/case-model/src/patterns/**`, `packages/case-model/src/index.ts`, `packages/case-model/src/graph/query.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/test/{patterns,lookalikes}.test.ts`, `packages/case-model/test/flows.ts`
- **Depends on:** BW-12-09
- **Acceptance:** A speck, a transfer of nothing and a made-up token from or to a near-copy are set aside; a payment to one, more than a speck from one, an address the wallet had dealt with, and three thousand strangers sending specks are not; any order gives the same findings. Plus the Definition of Done.
- **Out of scope:** Changing what the views count as dust; looking an address up
- **Estimate:** L

### BW-12-12 · Both sides of a bridge, by its record

- **Goal:** A flow file and a transfer table can hold what a bridge or swap service recorded with a transfer, and deposits and payouts are joined by that record alone or left unmatched with the reason (ADR-051).
- **Files touched:** `packages/case-model/src/import/flow-case.ts`, `packages/case-model/src/graph/types.ts`, `packages/case-model/src/graph/README.md`, `packages/case-model/src/graph/extract/transfers.ts`, `packages/case-model/src/patterns/**`, `packages/case-model/test/crossings.test.ts`
- **Depends on:** BW-12-11
- **Acceptance:** A payout joins its deposit by hash or by id, across chains and to a chain a case can't hold; the same time and amount without a record joins nothing; a shared id and records that disagree join nothing and say so; a file with no record imports to the same table as before. Plus the Definition of Done.
- **Out of scope:** Asking a service for its record; Bitcoin as a chain
- **Estimate:** L

### BW-12-13 · The same wallet on both sides of a mixer

- **Goal:** A wallet a mixer paid out to is a finding when it also paid in, or when a wallet on the paying side paid it directly (ADR-051).
- **Files touched:** `packages/case-model/src/patterns/**`, `packages/case-model/test/{patterns,mixer-links}.test.ts`
- **Depends on:** BW-12-11
- **Acceptance:** Each variant is found on Ethereum, and on Solana for Privacy Cash; a fee beside a withdrawal, a shared mixer alone, a service, a bridge's payout and a payer whose money the case doesn't show are not. Plus the Definition of Done.
- **Out of scope:** Matching a deposit to a withdrawal; a likelihood
- **Estimate:** M

### BW-12-14 · Lookalikes, crossings and mixer links in the Inspector

- **Goal:** The Inspector shows the three as derived claims, tells one wallet or transaction its own part, and cites a crossing's transactions on the chain each is on (ADR-051).
- **Files touched:** `packages/shell/src/views/Inspector/**`
- **Depends on:** BW-12-12, BW-12-13, BW-12-10
- **Acceptance:** A lookalike's page says which address it copies; a crossing is under both its transactions and both wallets, with two receipts that open; nothing says how sure. Plus the Definition of Done.
- **Out of scope:** Drawing a crossing on the map or the graph
- **Estimate:** S
