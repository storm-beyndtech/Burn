# burn

The `burn` binary (ADR-025). It reads the chain into a case folder as receipts you can verify.

```sh
burn fetch --chain solana --rpc <url> <signature|address> [--case <dir>]
burn case init <dir>
burn case show <dir>
```

- `burn fetch` with a signature reads that transaction. With an address, it reads the account and its most recent transactions, newest first (`--limit`, default 20; `--before <signature>` to page back). Each read is written as a receipt in `receipts/`. Each transaction's transfers are written to `transfers/<signature>.csv`, which the knowledge graph reads (ADR-042).
- `burn case show` counts what a folder holds and checks every receipt: its file name, its digests and its response bytes.
- Every command has `--help`.

## Exit codes

| Code | Meaning                                                                                                                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Everything requested was done.                                                                                                   |
| 1    | The run failed: bad arguments, an unwritable folder, an invalid response, or an endpoint on another cluster.                     |
| 2    | A stored receipt doesn't match its files (`burn case show`).                                                                     |
| 3    | A requested read couldn't complete: unavailable, timed out or refused. Everything else was still written, and the gap is listed. |

These follow ADR-025's amended exit codes; `burn verify` (BW-05-08) uses the same ones.

## The endpoint

- `--rpc` is your own JSON-RPC endpoint. Burn never ships a provider key, and it never prints or stores the URL: error messages leave it out, and receipts don't record it.
- Before reading anything, `burn fetch` asks the endpoint for its genesis hash and labels receipts with the cluster that hash names:
  - `mainnet-beta`, `devnet` or `testnet`;
  - for any other cluster, give it a name with `--network`.

  If the cluster you name doesn't match the endpoint, nothing is written.

## The cache

Reads go through the local receipt cache, in `BURN_CACHE` or the platform's cache folder under `burn/`. A cached answer comes back as the receipt first read, with its own `fetched_at`. `--no-cache` reads everything from the endpoint. `burn verify` never answers from the cache.

## Dependencies

- `reqwest`, with rustls on `aws-lc-rs`, carries HTTPS: certificates come from the operating system, and there's no OpenSSL.
- `tokio` runs it on a single-threaded runtime.
- Arguments are parsed by hand, so there's no parser dependency.

See `docs/intake/rust-dependencies.md`.
