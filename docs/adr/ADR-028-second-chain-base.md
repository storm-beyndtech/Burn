# ADR-028: Base is the second chain

- **Status:** accepted 2026-12-08
- **Date:** 2026-12-08
- **Deciders:** Storm (Victor Nwachukwu)

## Context
ADR-025 designs the `ChainAdapter` trait against two chains from the start: Solana first and one EVM chain second. It left the EVM chain to a benchmark at the start of the second-chain milestone. Leaving it open that long costs more than it saves. The adapter trait, the receipt fields for block anchors and finality, the fixtures, and the parity test all get shaped by the chain, and contributors and grant reviewers ask which chain is next. Storm asked for the decision now.

The candidates were the EVM chains where new-token and rug activity is high enough to matter for Rugburn's work, and where the data Burn needs (address history, receipts, logs and call traces) can be fetched on public or low-cost providers:

| Chain | New tokens per day (DEXTools, July 2026) | Notes |
|---|---|---|
| Solana (first chain) | about 53,600 | Already the first adapter |
| Base | about 6,800 | OP-stack L2, plain EVM JSON-RPC; the public endpoint has no debug or trace methods, but several providers serve archive data with trace and debug APIs |
| BNB Chain | about 6,300 | High scam density historically; archive and trace access is costlier |
| Ethereum | about 1,200 | Highest value per case, far fewer launches |

Explorer APIs are not a safe base for receipts either way: Etherscan cut free-tier chain coverage in 2025 and moved some free-tier chains to a shared call pool in August 2026, and its community endpoints need a paid plan from October 2026. Receipts come from JSON-RPC (ADR-025), so explorer APIs are at most a discovery aid.

## Decision
- **Base is the second chain.** The EVM adapter (`crates/burn-chain-evm`) ships with Base (chain id 8453) as its first configuration.
- **The chain id is configuration.** Nothing Base-specific goes into the trait or into `burn-core`. Ethereum and BNB Chain later need a configuration, recorded fixtures and the parity test, not a new adapter.
- **Receipts anchor to a finalized block.** An EVM receipt records the block number and hash and the `finalized` tag it was read at, so `burn verify` compares like with like. Unfinalized reads are allowed while investigating, but are marked and never count as a match.
- **Traces are optional per receipt.** A call trace is fetched only when a workflow needs internal transfers. If no configured provider serves it, the receipt records `unavailable`, and verify shows a gap, never a pass.
- **The M12 benchmark confirms; it doesn't choose.** The benchmark ticket (BW-12-01) measures Base on public and low-cost providers. Base stays unless it misses one of these thresholds:
  - address history (transfers and logs) back to the address's first activity, from at least one provider under the project's monthly RPC budget;
  - `debug_traceTransaction` or `trace_transaction` on at least two independent providers;
  - p95 latency under 1.5 s for receipt and log reads;
  - a cost per thousand of the calls Burn needs that fits the run budgets in ADR-026.
  If Base misses a threshold, this ADR is amended with the measured result and BNB Chain is benchmarked next, before the adapter is built.

## Alternatives considered
- **BNB Chain first.** It has a similar launch rate and a long rug history, but archive and trace access costs more, and Burn's verify promise depends on cheap re-fetching by anyone. It is the fallback if Base fails the benchmark.
- **Ethereum first.** Higher value per case and the best tooling, but far fewer launches, so fewer of Rugburn's cases would use it.
- **Keep the choice open until M12.** This was ADR-025's position. It leaves the trait, fixtures and receipt fields shaped by one chain only, which is exactly what ADR-025 says to avoid.

## Consequences
- **Easier:** the EVM adapter, fixtures and parity test can be designed now against a named chain. "Solana and Base" is a concrete sentence for the README and for grant applications.
- **Harder:** Base's public endpoint can't serve traces, so trace-dependent workflows need a configured provider, and verify has to show `unavailable` honestly when none is set.
- **To watch:** provider free tiers change often (the Etherscan changes above happened within a year). The benchmark records the date and the plan of every provider it measures, and the numbers are re-run before each release that touches the adapter.

## Sources
- DEXTools, "Are memecoins dead in 2026? What the on-chain data really says" (launch counts per chain, July 2026): https://www.dextools.io/tutorials/are-memecoins-dead-onchain-data-2026
- Base documentation, RPC overview and node providers (public endpoints serve no debug or trace methods): https://docs.base.org/base-chain/api-reference/rpc-overview and https://docs.base.org/base-chain/node-operators/node-providers
- Etherscan, "What's changing in the free API tier coverage and why", and the API changelog: https://info.etherscan.com/whats-changing-in-the-free-api-tier-coverage-and-why and https://docs.etherscan.io/changelog.md
