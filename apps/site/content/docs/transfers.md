---

title: Transfer tables
description: Bring transfers from anywhere as CSV. Which columns Burn needs, and what it does with rows it can't use.
---

`burn fetch` writes these for you. This page is for tables you already have: exports from an explorer, or another investigator's work.

## The simplest table

```text
signature,slot,block_time,source,target,lamports,fee_payer
4FqHgfNN…,395092675,2026-06-01T10:17:50Z,CXjqfegD…,GmanhKHF…,9234078286,CXjqfegD…
```

Use whole signatures and addresses. They are shortened here.

## Column names

Upper and lower case don't matter, and a space reads as `_`.

| For         | Burn takes                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------ |
| Transaction | `signature`                                                                                |
| Sender      | `source`, `from`, `from_address`                                                           |
| Receiver    | `target`, `to`, `to_address`                                                               |
| Amount      | `lamports` in whole lamports, `sol` as a decimal, or an export's `amount` with its `token` |
| Time        | `block_time`, `date_time`, `datetime`, `timestamp`, in ISO 8601 or Unix seconds            |
| Fee payer   | `fee_payer`                                                                                |

Prefer `lamports`. Burn keeps amounts exact and never rounds them.

## No signature

A row that names no transaction is still read. It is [reported](/docs/tiers/): drawn fainter, counted apart, and never used as evidence. Add the signature when you find it.

## The same transfer twice

One transfer often appears in two wallets' exports. When the transaction, both wallets, the asset and the amount agree, it counts once.

## What is left out

Burn reports these with the file and the line:

- a failed transaction, which moved nothing
- a token amount when the token's decimals aren't known
- a row with no sender, receiver or amount

## Times

A time with no zone is easy to get wrong by an hour. Write `Z` for UTC or give the offset, such as `+01:00`.
