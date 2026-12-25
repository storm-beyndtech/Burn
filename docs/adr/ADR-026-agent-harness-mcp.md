# ADR-026: Burn is an agent harness, exposed over MCP

- **Status:** accepted 2026-12-08 (amends the first non-goal in 01-vision)
- **Date:** 2026-12-08
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Burn should play a large role in agentic security: agents that triage, trace and draft findings, held to the same evidence rules as people. 01-vision currently rules out "chat panels or agent sessions inside the app" and only shows results agents leave in the case folder. That keeps the UI clean, but it makes agents outsiders. Burn can't constrain what they fetch, check their claims, or show their work next to the investigation. Agents reading chain data also face a specific attack: token names, memos, metadata and program logs are attacker-controlled strings, so on-chain data is a prompt-injection channel.

## Decision
- **Harness:** `crates/burn-mcp` serves the Burn core (ADR-025) as an MCP server. Any MCP-capable agent can drive an investigation. Burn doesn't bundle or prefer a model.
- **Tools, scoped by capability:**

  | Tool group | Examples | Default |
  |---|---|---|
  | Read case | entities, claims, receipts, timeline | on |
  | Fetch chain | transaction, account history, transfers | on, inside a per-run budget |
  | Analyse | backtrace funding, cluster by funder or timing | on |
  | Propose | add a derived observation or hypothesis with receipts | on, lands as a proposal |
  | Write observed | — | **never**: only core fetches create observed records |

- **Tiers stay honest.** An agent can't create an observed record. Its outputs land as derived or hypothesis, tagged with the run ID and the receipts they cite. A person accepts or rejects each proposal.
- **Every call is a record.** Each tool call is appended to `agent-runs.jsonl` with its inputs, receipts touched, cost and result. That's the M10 waterfall data, so the Runs view comes free.
- **In the app:** agent work is a **Runs view** in the dockview tree, beside the map and Inspector: transcript, tool calls, proposals and cost. It's not a drawer or a floating chat (08-guardrails still applies). Investigation and agent work stay in one body.
- **Untrusted chain strings.** Tool results mark chain-sourced text as data (structured fields, never mixed into instructions). The harness has an injection test suite built from real-shape adversarial token names and memos.
- **01-vision change:** replace the first non-goal with "A free-floating chat. Agents work through the harness and their runs are a view in the case."

## Alternatives considered
- **Keep agents outside:** simplest, but Burn gives up the trust layer (budgets, tiers, audit), which is its actual advantage.
- **Built-in chat agent tied to one model:** vendor lock-in, a drawer-shaped UI, and the core becomes model-specific.
- **Custom plugin protocol instead of MCP:** more work for every agent author, and no ecosystem.

## Consequences
- **Easier:** "every claim an agent makes is receipt-backed, budgeted and reviewable" is a strong grant and security story. Investigators keep using the agent they like.
- **Harder:** the harness becomes a security boundary. It needs threat modelling, injection tests, rate and cost limits, and careful defaults.
- **To watch:**
  - The MCP SDK choice (official Rust SDK or a thin JSON-RPC layer) and its licence go through intake.
  - The proposal-review UI must stay fast, or people will rubber-stamp proposals.
  - 01-vision, 08-guardrails and 16-analyst-workflows need edits in the ticket that accepts this ADR.

## Settled in BW-10-03 (2026-12-24)
The intake chose a thin JSON-RPC layer over the official Rust SDK: over stdio with tools only the protocol is five methods, and a security boundary is better with less code in it. No crate is added. The reasons, and when to look again, are in `docs/intake/mcp-server.md`.
