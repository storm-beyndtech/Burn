---

title: Put an agent on the case
description: Any agent that speaks MCP can work in your case, within limits you set. Every call is logged.
---

`burn-mcp` gives an AI agent a set of tools for one case folder. Burn doesn't come with a model and doesn't prefer one.

## Before you start

> [!warning] **What the agent reads goes to the company that runs its model.** That includes your notes. Don't point it at a case you wouldn't share with them.

## Set it up

Build it once, as in [Install](/docs/install/). Then add it to your agent's MCP settings. Most clients take this form:

```json
{
  "mcpServers": {
    "burn": {
      "command": "/path/to/burn-mcp",
      "args": ["--case", "/path/to/my-case"],
      "env": { "BURN_RPC_URL": "https://…" }
    }
  }
}
```

Leave `BURN_RPC_URL` out and the agent can read the case but not the chain. The agent never sees the URL.

## Set limits

| Option                      | Does                                                                            |
| --------------------------- | ------------------------------------------------------------------------------- |
| `--max-requests <n>`        | How many requests a run may send to your endpoint. 200 unless you say otherwise |
| `--credits-per-request <n>` | What one request costs on your plan                                             |
| `--max-credits <n>`         | How many credits a run may spend                                                |
| `--without <group>`         | Takes a group of [tools](/docs/agent-tools/) away                               |

A run is one start of the server. The request that would pass a limit isn't sent. The agent is told that the budget is spent, and so are you.

## Ask it something

Name the question and the case, and ask for proposals:

> Who paid the creators in this case, and did any wallet pay more than one? Start with the case overview. Propose what you find, with its receipts, and say what you couldn't read.

## Watch what it did

Press Alt+6 for the agents view. There is one bar for each call: when it started, how long it took, what it cost and how it ended. Failed, timed out and refused calls are named, not only coloured. Beside it, the calls are grouped by tool, the dearest first.

It all comes from `agent-runs.jsonl` in the case, so whoever gets the case can see what the agent did.

## What it can't do

- Make something observed. Only a read of the chain does that.
- Accept its own findings. It [proposes](/docs/proposals/), and a person decides.
- Change or delete a file that is already in the case.
- Open anything outside the case folder.

## Text that tries to give orders

Token names, memos and program logs are written by whoever pays for the transaction, and some are written to fool an agent. Burn hands all such text over marked as untrusted, and its tests attack every tool with it. A model can still be fooled, which is one more reason a person reviews every proposal.
