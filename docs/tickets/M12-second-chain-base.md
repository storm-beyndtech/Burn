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
