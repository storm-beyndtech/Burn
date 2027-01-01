---

title: Proposals
description: What an agent finds is a proposal. It becomes part of the case only when a person accepts it.
---

## What one holds

Each is a file in `proposals/`:

```json
{
  "confidence": 0.35,
  "createdAt": "2026-12-27T12:04:11.120Z",
  "id": "PRP-20261227T120411120-3fa1-001",
  "receipts": ["sha256:…"],
  "run": "run-20261227T120411120-3fa1",
  "statement": "…",
  "subjects": ["…"],
  "tier": "hypothesis",
  "version": 1
}
```

## The rules

- It is derived or a hypothesis. A proposal can't be observed.
- It cites at least one receipt, which the case has to hold and which still has to match its files.
- It names the run it came from, so you can read every call that led to it.
- It is written once and never changed.

## How to review one

1. Read the statement. Does it claim more than its receipts show?
2. Open each receipt.
3. Look at the run in the agents view. Did a call fail or run out of budget? Then something may be missing.
4. Ask what else would explain it. An exchange or a lender is the usual answer.

## Accept or reject

The rules are settled. A decision is kept beside the proposal in `<id>.review.json`, with its time and its reason. An accepted derived finding becomes a claim, and an accepted hypothesis becomes an open hypothesis. Neither becomes an observation.

> [!note] **You can't press Accept in the app yet.** The desktop app doesn't change files in a case, and this comes with editing. Until then, write what you accept as a [note or a claim](/docs/notes-and-claims/) of your own.

## Links from another program

`burn-mcp propose-links` takes links that another program worked out and makes proposals of them. No agent is involved. You choose which wallet or payer, and Burn reads each payment from the chain before it proposes it.

```sh
burn-mcp propose-links links.jsonl --case my-case --wallet <address>
```

Each proposal says that it was the earliest payment that was **read**, over which slots, and what could hide an earlier one.
