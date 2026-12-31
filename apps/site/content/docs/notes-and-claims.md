---

title: Notes and claims
description: How to write a case down so that Burn can link it. Plain Markdown, with a few lines at the top.
---

You can write these in any editor. Obsidian works well, because the links are the same.

## Links

`[[WAL-001]]` links to whatever has that name: a record's id, a file's name, a transaction's signature or an address. `[[WAL-001|the backer]]` shows other words.

A name that leads nowhere stays visible as missing until you add it.

You don't have to link everything. When your text names something the case knows, such as `OBS-002` or an address, Burn links it as a mention.

## A wallet

```text
---
type: wallet
id: WAL-001
address: FZFPHFemKiqs9v3evhmC1gGwRTgaTcUnNzWKUVT9iwW2
public_label: Backer
---

# WAL-001

Pays the creators of eight launches.
```

`address` ties the note to that wallet in every view. Aliases go in `aliases: [Backer, the lender]`.

## An observation

```text
---
type: observation
id: OBS-001
status: verified
confidence: 0.95
related_wallets: [WAL-001]
supports: [HYP-001]
---

# Eight creators were paid by one wallet
```

An observation is always something read from the chain. If you worked it out, write it as a derived claim. If you suspect it, write a hypothesis. `status` is `verified`, `cross-verified` or `draft`.

## A hypothesis

```text
---
type: hypothesis
id: HYP-001
status: open
confidence: 0.7
supports: [OBS-001, OBS-002]
contradicts: [OBS-004]
---

# One crew is behind these launches
```

`status` is `open`, `weakened` or `closed`. There is no `proved`.

Fill in `contradicts` as carefully as `supports`. It is the first thing a careful reader looks for.

## A claim

A claim is one statement with its tier, its confidence and what it rests on, anywhere in a note:

```text
> [!claim derived 0.8] WAL-001 paid for this launch. Receipts: [[5Qfg8WvP…]]
> ^clm-001
```

- After `!claim` comes the tier: `observed`, `derived` or `hypothesis`.
- Then the confidence, a number from 0 to 1.
- Every link in the block is something the claim cites. Use whole signatures. They are shortened here.
- The last line is the claim's own name, so another note can link to it with `[[OBS-001#^clm-001]]`.

A block with another tier, or a confidence outside 0 to 1, isn't read as a claim.

## Lists and dates

At the top of a note, lists go on one line in brackets or on lines that start with a dash. Give times in UTC, as `2026-06-04T08:18:22Z`. A date alone means some time that day, and Burn shows it that way.
