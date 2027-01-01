---

title: Launch lists
description: Tell Burn which tokens were launched, by whom and when. The campaign view is built on it.
---

A launch list is a `.json` file with a list of items. Each has a `mint` and a `creator`:

```json
[
  {
    "id": "TOK-001",
    "mint": "7HrvykrvPLrq19LxoqaEGy3DLESMbf5caVCPD5cZAPqY",
    "creator": "Ds25Qxig22m4cF4HG5TmtUoboheyHWCGUMBNnZpW1BkY",
    "created": "2026-06-04T08:18:22Z",
    "signature": "3f5A7r1rf4ntZzY2AqzFREHY7J1Txsjfv2UsJvqtnxMSSgPVAQZzwtwYsjUS3Qamnn8XmSyJcXWDQUbYY9mBxqnB"
  }
]
```

| Field       | Needed | Notes                                                                        |
| ----------- | ------ | ---------------------------------------------------------------------------- |
| `mint`      | Yes    | The token's address                                                          |
| `creator`   | Yes    | The wallet that created it. `creator_or_fee_payer` works too                 |
| `id`        | No     | A short name to show                                                         |
| `created`   | No     | Without it the launch is undated, and nothing can be shown to come before it |
| `signature` | No     | The transaction that created it, so others can check it                      |

The list can be anywhere in the file, inside other objects too.

## Then

Read each creator's early transactions into the case, and then those of whoever paid them. The [campaign view](/docs/campaign/) looks up to three transfers back.

If two files name different creators for one token, Burn keeps both, each with its file.
