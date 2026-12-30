# burn

The `burn` binary (ADR-025). It reads the chain into a case folder as receipts you can verify.

```sh
burn fetch --chain solana --rpc <url> <signature|address> [--case <dir>]
burn fetch --chain solana --rpc <url> --from <slot|time> --to <slot|time> [--case <dir>]
burn verify <case> --rpc <url> | --offline [--json]
burn case init <dir>
burn case show <dir>
```

- `burn fetch` with a signature reads that transaction. With an address, it reads the account and its most recent transactions, newest first (`--limit`, default 20; `--before <signature>` to page back). Each read is written as a receipt in `receipts/`. Each transaction's transfers are written to `transfers/<signature>.csv`, which the knowledge graph reads (ADR-042).
- `burn fetch` with `--from` and `--to` reads a window: every transfer anyone made between two moments (ADR-053). See below.
- `burn verify` reads every receipt in a case again and answers two questions for each, side by side (ADR-025, amended):
  - **stored**: are these the bytes the receipt names? `match`, `mismatch` or `missing`;
  - **chain**: does a new read agree? `match`, `mismatch` (with a diff of the paths that differ), `unavailable` (a JSON-RPC error such as pruned history, a timeout, or another cluster), or `not requested` with `--offline`.

  Each block of a window is one more read to verify. It's listed only when something is wrong, with the gaps the window states for itself.

  `unavailable` is a gap, never a pass. Sources the case cites from off the chain (`evidence.json`) are listed as cited, not chain-verifiable. `--json` prints every outcome.
- `burn case init` makes the folder, with a `.gitattributes` that keeps git from rewriting the evidence on Windows.
- `burn case show` counts what a folder holds and checks every receipt: its file name, its digests and its response bytes.
- Every command has `--help`.

## Windows

```sh
burn fetch --chain solana --rpc <url> --case <dir> --from 2026-12-18T20:21:33Z --to 2026-12-18T20:22:33Z
```

A window runs from its first moment up to, but not including, its second. Each is a slot, or a time in UTC (`Z`) or with an offset (`+01:00`). It's always read at `finalized`, and never through the cache.

It's written to `windows/<network>-<from>-<to>/`:

- `blocks/<slot>.csv` holds the block's transfers, in the block's order;
- `blocks/<slot>.json` holds the block's hash, parent, time and counts, and the table's SHA-256. It's written after the table, so once it's there the table can be read, even while the rest is still being fetched;
- `window.json` sums the window up.

**Every slot is accounted for.** A slot was read, or a block that was read shows it was empty, because it names an earlier slot as its parent. Anything else is listed under `gaps` with the reason, and the run ends with exit code 3. A node's own word that a slot "was skipped, or missing" isn't proof.

**Running the same command again carries on.** Blocks that are there and agree with their tables are kept. A read that fails is tried once more; after eight failures in a row the run stops asking.

**What it costs.** One request per block and a few more to place the ends. Measured on mainnet in 2026: 150 to 280 blocks a minute, 4 to 12 MB of JSON each, and about a fifth of that on the wire. The answers aren't kept: a window takes 0.2 to 0.4 MB of disk a block. `--max-blocks` (default 1000) stops a run that would read more than you meant, and the next one goes on from there.

**What it leaves out.** A row is an instruction that states a transfer. A block's `unstated` counts the transactions that also moved SOL without one, such as a closed token account paying its lamports back. `undecoded` lists the transactions that couldn't be read. To cite a transfer, fetch its transaction by signature: that writes the receipt with its bytes.

The knowledge graph doesn't read windows by itself (`packages/case-model/src/graph/README.md`).

## Exit codes

| Code | Meaning                                                                                                                                                                                |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Everything requested was done.                                                                                                                                                         |
| 1    | The run failed: bad arguments, an unwritable folder, an invalid response, or an endpoint on another cluster.                                                                           |
| 2    | A mismatch: a stored receipt doesn't match its files, or the chain now answers differently (`burn verify`, `burn case show`).                                                          |
| 3    | A requested read or check couldn't complete: unavailable, timed out or refused, or a window with a gap. Everything else was still done, and the gap is listed. A mismatch outranks it. |

These follow ADR-025's amended exit codes.

## What a new read is compared with

The comparison rules are `burn-compare/2`, versioned per RPC method (ADR-025 amendment 5):

- A **fixed read** (a transaction, a block at a slot, a history page pinned with `--before`) must come back the same once the JSON-RPC `id` and `jsonrpc` are set aside. Any other difference is a `mismatch`. An endpoint that answers `null` has no record of the read, often because it doesn't keep history this old: that is `unavailable`, so try one that keeps the whole chain.
- A **moving read** answers only for the moment it was asked: the chain head (`getSlot`), account state (`getAccountInfo`), and the newest page of an address's history. A standard RPC node can't answer it as it was at the recorded slot. So an identical answer is a `match`, and a changed one is `unavailable` with the reason. It's neither a pass nor a contradiction. An address fetched with `burn fetch` therefore verifies with exit 3 once anything about it has changed; its transactions are the fixed reads that carry the evidence.

- **A window's block** is compared by what the window keeps of it (`burn-window/1`, ADR-053): the block's hash, parent and time, its counts, and the SHA-256 of the table made from the new answer. The answer's wording is no part of it, so a second provider, or another version of the node, can confirm a window. A block whose table another version of the decoder made is `unavailable`: fetch the window again.
- **`window.json`** must follow from the blocks beside it and the receipts it cites, and the chain must still have the block that closes the window.

## The endpoint

- `--rpc` is your own JSON-RPC endpoint. Burn never ships a provider key, and it never prints or stores the URL: error messages leave it out, and receipts don't record it.
- Before reading anything, `burn fetch` and `burn verify` ask the endpoint for its genesis hash and labels receipts with the cluster that hash names:
  - `mainnet-beta`, `devnet` or `testnet`;
  - for any other cluster, give it a name with `--network`.

  If the cluster you name doesn't match the endpoint, nothing is written or verified. `burn verify` reports a receipt from another cluster as `unavailable`.
- An endpoint that answers HTTP 429 (too many requests) is asked again up to 5 more times, after the wait its `Retry-After` names or 1, 2, 4, 8 and 16 seconds, never more than 30 seconds at once. A read still refused after that is `unavailable`.

## The cache

Reads of a signature or an address go through the local receipt cache, in `BURN_CACHE` or the platform's cache folder under `burn/`. A cached answer comes back as the receipt first read, with its own `fetched_at`. `--no-cache` reads everything from the endpoint. `burn verify` never opens the cache: every receipt is read again from the endpoint, and an identical request is sent once per run.

## Dependencies

- `reqwest`, with rustls on `aws-lc-rs`, carries HTTPS: certificates come from the operating system, and there's no OpenSSL. Its `gzip` feature lets answers arrive compressed (ADR-053).
- `tokio` runs it on a single-threaded runtime.
- Arguments are parsed by hand, so there's no parser dependency.

See `docs/intake/rust-dependencies.md`.
