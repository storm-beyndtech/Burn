# ADR-042: Receipts in the case folder

- **Status:** accepted 2026-12-18
- **Date:** 2026-12-18
- **Deciders:** Storm (Victor Nwachukwu)

## Context
A receipt (ADR-025) is one chain read: the request, the response bytes exactly as they arrived, and the SHA-256 of a canonical form (`burn-core`'s `receipt` module, rules `burn-canonical/1`). `burn fetch` (BW-05-07) writes receipts into a case folder, and `burn verify` (BW-05-08) reads them back.

The folder's files are set by ADR-020, and their types by ADR-021. Neither names a receipt. BW-05-06 must write files that validate against the case-format JSON Schema, and that schema is generated from zod (ADR-029), so a receipt needs a zod type first.

## Decision
- **Where receipts live:** two files per receipt in `receipts/`, named by the receipt's canonical digest in hex:
  - `<digest>.json` holds what describes the read;
  - `<digest>.response.json` holds the response bytes exactly as they arrived. It's never rewritten, reformatted or normalised.
  
  Keeping the bytes in their own file keeps them exact and leaves both files readable in a git diff.
- **The receipt file (`Receipt`, a new zod type in case-model):**

  ```json
  {
    "version": 1,
    "chain": "solana",
    "network": "mainnet-beta",
    "method": "getTransaction",
    "params": ["<signature>", { "commitment": "finalized", "encoding": "jsonParsed", "maxSupportedTransactionVersion": 1 }],
    "finality": "finalized",
    "anchor": { "number": "483134776", "hash": null },
    "fetchedAt": "2026-12-18T21:30:00Z",
    "rules": "burn-canonical/1",
    "requestKey": "sha256:<hex>",
    "digest": "sha256:<hex>",
    "rawDigest": "sha256:<hex>"
  }
  ```

  - `params` is the request's parameters as JSON.
  - `anchor` is `null` when the read has none. `anchor.number` is a decimal string, as amounts are (ADR-029), so u64 slots and blocks survive.
  - `fetchedAt` is RFC 3339 in UTC.
  - `rawDigest` is the SHA-256 of the `.response.json` bytes, so a changed byte shows up without the chain.
- **The same digest twice keeps the first.** Two reads with the same canonical digest are the same evidence. The file written first stays, with its time and bytes, and a later read never overwrites it ("earlier receipts are kept", ADR-025 amendment 1). A read that differs gets its own digest and its own pair of files, so a changed answer sits beside the old one rather than replacing it.
- **Checks neither schema can express** are listed in the schema's description as rules about files (ADR-029, amended), and the Rust core tests them:
  - `digest`, `requestKey` and `rawDigest` match the files;
  - the file is named by its digest.
- **Derived records (added at acceptance, 2026-12-18):** BW-05-06 also writes what it reads from a transaction as a transfer table that the knowledge graph already reads (ADR-031). It writes `transfers/<signature>.csv`, one row per transfer, in the transaction's order:
  - columns `signature`, `block_time`, `from_address`, `to_address`, `kind` and `fee_payer`;
  - `lamports` for SOL, or `token_address` and `units` (base units) for a token;
  - `receipt`, the canonical digest of the receipt the row was read from;
  - `instruction` and `network` (added by ADR-032 for BW-05-13): where in the transaction the transfer is, `<outer>` or `<outer>.<inner>`, and the network the receipt names. Two identical legs then stay two transfers, and the same signature on two networks is never merged.
  
  ADR-031 has no column for token base units, so a token row leaves `lamports` empty, and the graph reports it rather than misreading it until a ticket reads `units` with the mint's decimals. A failed transaction moved nothing (ADR-031), so it gets no table; its receipt is still written.
- **Not in this decision:**
  - how claims and observations cite a receipt;
  - whether the knowledge graph indexes receipts;
  - receipts for off-chain sources.

  Each comes with the ticket that needs it (BW-05-11 to BW-05-14, under ADR-032).

## Alternatives considered
- **The raw bytes inside the receipt file, as base64 or a JSON string:** base64 is exact but unreadable in a diff. A string re-encodes the bytes, and a response that isn't valid UTF-8 can't be held at all.
- **Files named by request key:** two reads of the same request with different answers would collide, and the later one would replace the evidence.
- **One `receipts.jsonl` for the case:** append-only and compact, but every read rewrites one growing file, and a single receipt can't be checked or cited on its own.

## Consequences
- **Easier:** a case folder carries its own chain evidence, and `burn verify` needs nothing else. Anyone can check a receipt's bytes with `sha256sum`.
- **Harder:**
  - Big cases hold many small files. Responses are kept whole; `getTransaction` responses run to about 25 KB.
  - BW-05-06 now touches case-model for the zod type and the regenerated schema.
- **Amends:**
  - ADR-020 (a new folder, `receipts/`);
  - ADR-021 (a new type, `Receipt`);
  - ADR-029 (a list of rules about files);
  - BW-05-06's files touched;
  - ADR-031 (a `receipt` and a `units` column, which the graph doesn't read yet).
