# burn-mcp

Burn's core as an MCP server over stdio (ADR-026). An MCP client starts it on one case folder, and the agent works through its tools. Burn doesn't bundle a model or prefer one.

```sh
burn-mcp --case path/to/case
```

Set `BURN_RPC_URL` to your Solana endpoint to let the agent fetch. Without it the `chain_` tools refuse. The endpoint is never printed, returned or written.

**What the agent reads goes to whoever runs its model.** The case's notes and receipts are read on request. Don't point it at a case you wouldn't share with that provider.

## Tools

| Group       | Tools                                                                                         | Writes to the case                             |
| ----------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Read case   | `case_overview`, `case_transfers`, `case_receipts`, `case_receipt`, `case_notes`, `case_note` | nothing                                        |
| Fetch chain | `chain_transaction`, `chain_history`, `chain_account`                                         | `receipts/` and `transfers/`, through the core |
| Analyse     | `analyse_funders`, `analyse_common_funders`                                                   | nothing                                        |
| Propose     | `propose_finding`                                                                             | `proposals/`                                   |

## What a run may do

A run is one start of the server. It has 200 requests to the endpoint unless `--max-requests` says otherwise, and `--max-credits` limits what they cost at `--credits-per-request`. The request that would pass a limit isn't sent: the tool stops, the call is `refused`, and its reason names the budget. Reads the receipt cache can answer still work. `--without <group>` switches a group of tools off: they aren't listed, and a call to one is refused.

## Rules it keeps

- **No tool creates an observed record.** Only the core does, from a chain read. A proposal is derived or a hypothesis, and cites at least one receipt that the case holds and that still matches its files. A test runs every tool and checks which files appear, and that no file already there changes.
- **Text from others is marked.** Anything from the chain or a case file comes back as `{"untrusted_text": "…"}`. An address, signature, digest, time or amount is a plain string only when it has that shape. Reasons and descriptions are fixed text from this crate.
- **Nothing outside the case.** A note is opened only if the listing gives its path, and links aren't followed.
- **Gaps stay gaps.** An endpoint that doesn't answer is an error with its reason, never an empty result. The analyse tools say they only cover the transfers the case holds.

## The run log

Each call adds one line to the case's `agent-runs.jsonl`: the tool, its arguments, when it ran, how it ended, the receipts it touched, what it cost and what it answered (ADR-021). A refused call is there too, with its reason. If the line can't be written, the agent gets an error in place of the answer. A request or an answer longer than 8,000 characters keeps its start. `usd` is null, as the harness doesn't know your provider's price.

## Proposals

`proposals/<id>.json` holds one proposal (ADR-020, amended):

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

A person's decision goes beside it, in `<id>.review.json`, and the app writes that. An accepted finding becomes a claim or a hypothesis in `findings/`, never an observation.

## Links from another program

`burn-mcp propose-links` is for a person at a terminal, with no agent in it (ADR-054). It takes links that another program worked out from one of the case's windows, such as [Funding Topology](https://github.com/BeyndtechArc/funding-topology):

```sh
burn fetch --chain solana --rpc <url> --case path/to/case --from <time> --to <time>
funding-topology links path/to/case/windows/<window> --out links.jsonl
burn-mcp propose-links links.jsonl --case path/to/case --wallet <address>
```

`--wallet` takes the links of an address that was paid, `--payer` those of an address that paid. The window has to state each payment, and so does the chain when it's read again: that read is the receipt the proposal cites. The statement is Burn's own, and names what could hide an earlier payment. A payment is proposed once, whatever was decided on it.

It goes through `chain_transaction` and `propose_finding`, so the budget and the run log hold here too.

How MCP is spoken, and why there's no SDK, is in `docs/intake/mcp-server.md`.

## Hostile text

Token names, memos, metadata and program logs are written by whoever pays for the transaction. `tests/injection/` holds attacks of each kind, with what each one tries, and runs them through every tool from every place an attacker can write. The suite shows that Burn keeps them as marked data and never repeats one in its own words. It can't show that a model won't follow one it reads, so a person still reviews what an agent proposes.

One limit: an address is shown plainly when it decodes to 32 bytes, and a vanity address can spell a short word.
