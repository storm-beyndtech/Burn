---

title: Check a case
description: burn verify reads the chain again and says, for each receipt, whether it still holds. Anyone can run it.
---

This is for the person who gets the case as much as for the one who made it.

```sh
burn verify path/to/case --rpc "$SOLANA_RPC_URL"
```

Use a different provider from the one the case was made with. Then you aren't trusting the investigator's provider either.

## Two questions for each receipt

| Column | Asks                                   | Answers                                     |
| ------ | -------------------------------------- | ------------------------------------------- |
| stored | Are these the bytes the receipt names? | match, mismatch, missing                    |
| chain  | Does a new read agree?                 | match, mismatch, unavailable, not requested |

Every receipt is read again from the endpoint, never from the local cache. A mismatch comes with what differs.

> [!note] **Unavailable is a gap, never a pass.** Your provider may not keep old transactions, or may have refused the request.

Some answers change by nature, such as an account's balance now. If one has changed since, Burn reports it as unavailable with the reason and not as a mismatch.

## Without a network

```sh
burn verify path/to/case --offline
```

This checks only that the stored bytes match their receipts. Nothing is sent.

## Exit codes

| Code | Means                                                 |
| ---- | ----------------------------------------------------- |
| 0    | Every check was met                                   |
| 1    | The run failed, for example because of a bad argument |
| 2    | A mismatch                                            |
| 3    | A check couldn't complete                             |

A mismatch outranks a check that couldn't complete. Add `--json` to get every outcome on one line, for a script or a CI job.

## If you find a mismatch

1. Run it again with another provider.
2. If `stored` is a mismatch, the files were changed after they were written. Ask for the original case.
3. If `chain` is a mismatch, read what differs. Then look at the transaction yourself.
