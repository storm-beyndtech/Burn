---

title: Receipts
description: For every read of the chain, Burn keeps the question, the exact answer and a hash of it.
---

A screenshot of an explorer proves that you had a screenshot. A receipt lets someone else ask the chain the same question and compare.

## What is in one

Each read makes two files in `receipts/`:

| File                     | Holds                                                                     |
| ------------------------ | ------------------------------------------------------------------------- |
| `<digest>.json`          | What was asked, of which network, at which finality, when, and the hashes |
| `<digest>.response.json` | The endpoint's answer, byte for byte                                      |

A receipt looks like this:

```json
{
  "anchor": { "hash": null, "number": "483135566" },
  "chain": "solana",
  "digest": "sha256:12fd48b6…",
  "fetchedAt": "2026-12-18T21:30:00Z",
  "finality": "finalized",
  "method": "getAccountInfo",
  "network": "mainnet-beta",
  "params": ["ping6gwB…", { "commitment": "finalized", "encoding": "base64" }],
  "rawDigest": "sha256:bbeeb565…",
  "requestKey": "sha256:d61bb42b…",
  "rules": "burn-canonical/1",
  "version": 1
}
```

- `digest` is the hash of the answer's meaning. Providers format the same answer differently, so Burn puts it in one fixed form before it hashes it. That is what lets a second provider confirm it.
- `rawDigest` is the hash of the exact bytes that came back.
- `anchor` is the slot the answer belongs to.

## What a receipt proves

That an endpoint gave this answer to this question. When a new read agrees, on a provider of your choice, that is good reason to believe the chain says so.

## What it doesn't prove

- That a claim resting on it is right. That is your reasoning, and the [proof view](/docs/proof/) shows it.
- That the provider was honest when it was made. That is why [verify](/docs/verify/) asks again.
- Anything off the chain. A web page or a post you cite is listed as cited, not as checkable.

## Don't edit them

Burn finds any change to a receipt or its answer and reports a mismatch. The receipts never hold your RPC URL.
