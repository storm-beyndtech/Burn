# burn-chain-solana

Burn's Solana adapter (ADR-025). It implements `burn_core::chain::ChainAdapter` over JSON-RPC, and every read comes back with its receipts.

| Read               | Method                                                       | Receipt anchor              |
| ------------------ | ------------------------------------------------------------ | --------------------------- |
| `transaction`      | `getTransaction`, `jsonParsed`, versions up to 1             | the transaction's slot      |
| `transactions_for` | `getSignaturesForAddress`, newest first, paged with `before` | none                        |
| `account`          | `getAccountInfo` with a zero-length data slice               | the context slot            |
| `block`            | `getBlock` without transactions or rewards                   | the slot and its block hash |
| `anchor`           | `getSlot`, then `getBlock` for that slot                     | both                        |

## Transport

The adapter builds requests and reads responses. A `Transport` carries the bytes. The HTTP transport belongs to the `burn` binary (BW-05-07), which is given the user's endpoint. This crate depends only on `burn-core`. `Recorded` answers from recorded responses with no network.

## What a transaction reads as

- **Failed transactions** keep their fee, signers, calls and error (`ext.error`, the canonical JSON of `meta.err`), but have no transfers. The case format reads a failed transaction as no funds moved (ADR-031).
- **Transfers** come from parsed instructions that state an amount:
  - system `transfer`, `transferWithSeed`, `createAccount` and `createAccountWithSeed`, in lamports;
  - token `transfer` and `transferChecked`, for both token programs, in base units.
- **Token transfers:** `from` and `to` are the owners of the token accounts, taken from the transaction's token balances. `ext` keeps the token accounts themselves. When the response doesn't name an owner, the token account stands in for it. A plain `transfer` takes its mint from the token balances; if they don't name one, the read fails rather than guess.
- **Positions:** a top-level instruction `i` sits at `[i]`, and the `j`-th instruction it ran inside sits at `[i, j]`.
- **Not read as transfers yet:**
  - `closeAccount`, which returns an account's lamports without stating how many;
  - instructions a node doesn't parse.

  Both are still listed as calls.

## Errors

- Data the node can't serve now is `Unavailable`, never a pass:
  - a skipped slot;
  - pruned or missing history;
  - an unhealthy node;
  - a minimum context slot not reached;
  - a paging signature the node can't find (Agave 4.0, -32020).
- A transaction version newer than 1 is `Unsupported`, never read in part.
- Only `finalized` and `confirmed` are read. `processed` can still be rolled back.

## Recordings

`tests/recordings` holds public Solana mainnet responses, recorded on 2026-12-18 from the public endpoint with no key. The transactions were picked from one block (slot 483134776); none comes from a case. Each recording is a request body and the response bytes exactly as they arrived. A test checks that no recording holds a key or an endpoint.
