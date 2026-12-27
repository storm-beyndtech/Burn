# Intake: how burn-mcp speaks MCP

- **Ticket:** BW-10-03 (ADR-026 leaves this choice to intake)
- **Sources, read 2026-12-24:**
  - The Model Context Protocol specification, revision 2026-07-28 (modelcontextprotocol.io): the changelog, the base protocol, versioning, the stdio transport, `server/discover` and tools.
  - `rmcp`, the official Rust SDK (github.com/modelcontextprotocol/rust-sdk), from its crates.io record: 3.17.0, Apache-2.0, Rust 1.88 or later.
- **Decision:** a thin JSON-RPC layer in `crates/burn-mcp/src/protocol.rs`, on the strict JSON reader `burn-core` already has. No SDK and no new crate.
- **Why not the SDK.** Its licence is allowed, and it's the obvious choice for a larger server. For this one:
  - The harness is a security boundary (ADR-026), so less code in it is better. Over stdio with tools only, the protocol is five methods.
  - `burn-core`'s reader refuses a message with the same key twice, invalid UTF-8 and deep nesting. A serde-based reader would need that added.
  - It had five releases from 2026-12-14 to 2026-12-22. Every crate here is pinned exactly, so each would be a review.
- **When to look again:** if Burn needs HTTP, authorisation, tasks or subscriptions over MCP.
- **Provenance and licence:** nothing is copied. The layer is written from the specification.
- **Destination:** `crates/burn-mcp/`

## What it serves

| Method | Revision 2026-07-28 | 2025-11-25 and 2025-06-18 |
|---|---|---|
| `server/discover` | yes | no |
| `initialize`, `ping` | no: the revision removed them | yes |
| `tools/list`, `tools/call` | yes | after `initialize` |

- A request that carries its version in `_meta` is served by the current revision. A version Burn doesn't speak gets error -32022 with the one it does.
- A client that sends neither a version nor `initialize` gets an error, not a guess.
- Calls run one at a time, so a `notifications/cancelled` is read after the call it names has been answered. The specification allows that, and a call has a deadline of its own.
- A tool's answer is one JSON value. It's sent as `structuredContent` and again as the text block, as the specification asks, and never as prose.
