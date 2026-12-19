# burn

The `burn` binary (ADR-025). It reads the chain into a case folder as receipts you can verify.

```sh
burn fetch --chain solana --rpc <url> <signature|address> [--case <dir>]
burn verify <case> --rpc <url> | --offline [--json]
burn case init <dir>
burn case show <dir>
```

- `burn fetch` with a signature reads that transaction. With an address, it reads the account and its most recent transactions, newest first (`--limit`, default 20; `--before <signature>` to page back). Each read is written as a receipt in `receipts/`. Each transaction's transfers are written to `transfers/<signature>.csv`, which the knowledge graph reads (ADR-042).
- `burn verify` reads every receipt in a case again and answers two questions for each, side by side (ADR-025, amended):
  - **stored**: are these the bytes the receipt names? `match`, `mismatch` or `missing`;
  - **chain**: does a new read agree? `match`, `mismatch` (with a diff of the paths that differ), `unavailable` (a JSON-RPC error such as pruned history, a timeout, or another cluster), or `not requested` with `--offline`.

  `unavailable` is a gap, never a pass. Sources the case cites from off the chain (`evidence.json`) are listed as cited, not chain-verifiable. `--json` prints every outcome.
- `burn case show` counts what a folder holds and checks every receipt: its file name, its digests and its response bytes.
- Every command has `--help`.

## Exit codes

| Code | Meaning                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Everything requested was done.                                                                                                                                 |
| 1    | The run failed: bad arguments, an unwritable folder, an invalid response, or an endpoint on another cluster.                                                   |
| 2    | A mismatch: a stored receipt doesn't match its files, or the chain now answers differently (`burn verify`, `burn case show`).                                  |
| 3    | A requested read or check couldn't complete: unavailable, timed out or refused. Everything else was still done, and the gap is listed. A mismatch outranks it. |

These follow ADR-025's amended exit codes.

## What a new read is compared with

The comparison rules are `burn-compare/1`, versioned per RPC method (ADR-025 amendment 5):

- A **fixed read** (a transaction, a block at a slot, a history page pinned with `--before`) must come back the same once the JSON-RPC `id` and `jsonrpc` are set aside. Any other difference is a `mismatch`.
- A **moving read** answers only for the moment it was asked: the chain head (`getSlot`), account state (`getAccountInfo`), and the newest page of an address's history. A standard RPC node can't answer it as it was at the recorded slot. So an identical answer is a `match`, and a changed one is `unavailable` with the reason. It's neither a pass nor a contradiction. An address fetched with `burn fetch` therefore verifies with exit 3 once anything about it has changed; its transactions are the fixed reads that carry the evidence.

## The endpoint

- `--rpc` is your own JSON-RPC endpoint. Burn never ships a provider key, and it never prints or stores the URL: error messages leave it out, and receipts don't record it.
- Before reading anything, `burn fetch` and `burn verify` ask the endpoint for its genesis hash and labels receipts with the cluster that hash names:
  - `mainnet-beta`, `devnet` or `testnet`;
  - for any other cluster, give it a name with `--network`.

  If the cluster you name doesn't match the endpoint, nothing is written or verified. `burn verify` reports a receipt from another cluster as `unavailable`.
- An endpoint that answers HTTP 429 (too many requests) is asked again up to 5 more times, after the wait its `Retry-After` names or 1, 2, 4, 8 and 16 seconds, never more than 30 seconds at once. A read still refused after that is `unavailable`.

## The cache

Reads go through the local receipt cache, in `BURN_CACHE` or the platform's cache folder under `burn/`. A cached answer comes back as the receipt first read, with its own `fetched_at`. `--no-cache` reads everything from the endpoint. `burn verify` never opens the cache: every receipt is read again from the endpoint, and an identical request is sent once per run.

## Dependencies

- `reqwest`, with rustls on `aws-lc-rs`, carries HTTPS: certificates come from the operating system, and there's no OpenSSL.
- `tokio` runs it on a single-threaded runtime.
- Arguments are parsed by hand, so there's no parser dependency.

See `docs/intake/rust-dependencies.md`.
