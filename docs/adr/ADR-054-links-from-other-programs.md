# ADR-054: Links from other programs come in as proposals

- **Status:** accepted 2026-12-30
- **Date:** 2026-12-30
- **Deciders:** Storm (Victor Nwachukwu)

## Context
A window (ADR-053) holds every transfer in a stretch of the chain, and other programs can read it while it lands. Funding Topology is the first: it finds each address's earliest payment in the window and who paid its fee. It's a repo of its own, kept small, and its code is open.

Its links are worth something in a case only if a person chooses which ones come in, and if each one still rests on the chain and not on the program that found it. A minute of mainnet gives some 20,000 links, and most are the rent of accounts that programs open.

## Decision
`burn-mcp propose-links <links file> --case <folder> --wallet <address> | --payer <address>` turns picked links into proposals (ADR-026).

- **The other program only reads.** It gets the window's files and writes a file of its own. It never writes to the case. Funding Topology's format is in its `docs/links.md`, and `crates/burn-mcp/tests/links/` holds a file it wrote, so a change on either side fails a test.
- **A person picks.** Without `--wallet` or `--payer` nothing runs. When more links match than `--limit` allows (20, at most 50), none are proposed and the count is given.
- **The window has to state the payment,** in a table that matches its SHA-256, and its gaps have to be the ones the links were worked out with. A window that was filled in since then needs the links worked out again.
- **The chain has to state it too.** Burn reads each transaction by its signature. That keeps an ordinary receipt with its bytes, which a window doesn't have, and the proposal cites that receipt.
- **Burn words the finding.** The statement says "the earliest payment that was read", over which slots, and what could hide an earlier one: slots not read, SOL that moved without a stated transfer, and what came before the window. It says when the address was already spending. It always says that the link doesn't show who controls either address.
- **The tier is derived, and the confidence is 1.** The number is about the statement as worded, which claims no more than the window shows. It isn't a likelihood that the payer stands behind the address.
- **A payment is proposed once.** One that was accepted or rejected isn't proposed again.
- **It uses the harness's own tools,** `chain_transaction` and `propose_finding`. The request budget, the run log and the rules on proposals are the ones an agent has, and there's no second way into `proposals/`.

"Earliest" stays the other program's word. Burn checks the payment, not that nothing in the window came before it.

## Alternatives considered
- **Put Funding Topology's code in Burn:** one language fewer to install, but the same rules would then live in two places, or its own repo would be empty.
- **Write the links straight into the knowledge graph:** thousands of edges that nobody chose, from a program Burn can't vouch for.
- **A new tool for agents:** an agent can already do this with the two tools it has. This is for a person at a terminal.
- **A command of `burn`:** where a person would look first. `burn-mcp` has the proposals, the budget and the run log and depends on `burn-cli`, so that would mean moving all three into the core. Worth doing when a second command needs them.
- **Work out "earliest" again in Rust:** it would catch a wrong link, and it's the other program's whole job a second time.

## Consequences
- **Easier:** any program that can read a CSV can offer links to a case, and none of them can add to its records.
- **Harder:** one request to the endpoint for each link.
- **Watch:** other kinds of link. Each needs its own wording and its own check against the table.
- **Amends:** ADR-026 (a person can run the harness's tools without an agent).
