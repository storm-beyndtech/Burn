# ADR-046: A traced EVM case can be imported and read before Burn has an EVM adapter

- **Status:** proposed
- **Date:** 2026-12-25
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Burn reads Solana cases. Storm has a finished trace of the withdrawals of 25 December 2026, on Ethereum, Base and Optimism, as one JSON file with a transaction hash on every row. It has to open on the map, the graph and the timeline now. The EVM adapter is M12 work (ADR-028) and starts with a benchmark, so nothing in Burn can fetch or verify those transactions yet.

Three things stood in the way. The case model held Solana keys only. The map works its columns out from the money alone, so an exchange, a swap contract and a destination can share a column. And nothing in the model could hold a public post without calling it an observation.

## Decision
1. **The case model knows four chains:** `solana`, `ethereum`, `base` and `optimism` (`eip155:1`, `eip155:8453`, `eip155:10`; a file may write either form).
   - An EVM address or transaction hash is `0x` hex, matched without regard to case and kept in lower case. It is never turned into base58, and a key that doesn't fit its chain doesn't parse.
   - Amounts stay integer base units, with the asset's decimals. A number is never read through a float.
   - A node's id holds its chain, so one `0x` address on two chains is two wallets. A bare address that names both is ambiguous and is never matched to either; `base:0x…` says which.
2. **A flow case is imported, not patched.** `importFlowCase()` checks the file and writes the files a case folder would hold: a note per wallet and chain, one transfer table, observations and statements. The index reads those as it reads any case. An amount that contradicts its base units, or an address the file doesn't list, stops the import. Nothing is mended.
3. **Every transfer keeps its hash as its receipt.** A milestone's note cites its transaction in a `receipts` field, which gives a `cites` edge from the note, as a claim's links do from the claim. The Inspector lists the hashes of a wallet's transfers under Receipts. A hash is what an analyst can check by hand. It isn't a verified receipt in ADR-025's sense: chain reads, `receipts/` and `burn verify` stay Solana only until BW-12-02.
4. **The case may say what part a wallet plays and which column it stands in** (`map_part`, `map_stage` in its note). These are the file's labels. They don't say who owns a wallet, and the map, the graph and the Inspector show them as "In the case". A job is still derived from the links (ADR-044).
   - When a case gives stages, the map uses them for its columns and names each column by the parts in it. No wallet is folded into a crowd. A case that gives none is laid out as before.
   - An address with no confirmed label is called unlabelled, in the column of the sources it stands with.
5. **Dust is a layer of its own.** A transfer the file ties to a lookalike address is marked `dust`: what the lookalike sent, and the zero-value transfers that name it. It is drawn in grey, never summed with money, counted apart, and gives no wallet a job. A lookalike stands under the map.
6. **A public post is a statement, not an observation.** It is a note with `type: statement`, an author and a time. The timeline has a lane for statements, with a marker of its own shape, and the Inspector says it wasn't read from a chain.
7. **A local case opens in development only.** `/?case=NAME` reads `cases/NAME.json` through the dev server. A name it hasn't got is answered with the names it has. Git ignores `cases/`, and no build has the switch, the route or the file. Opening a folder stays FolderSource's job (M16).

To open one: put the file in `cases/`, run `pnpm dev`, and open `http://localhost:5173/?case=NAME`. The test of the real case's totals reads the same file, and says it was skipped on a machine without it.

## Alternatives considered
- **Wait for M12.** The case is finished and its rows can already be checked by hand on an explorer.
- **Put hex keys in as made-up base58.** Every key would be false, and no receipt could be looked up.
- **Read the JSON in the views.** That is a second model beside the index, which ADR-019 rules out.
- **Commit the case as a fixture.** It is real case data, and `fixtures/` is synthetic.

## Consequences
- **Easier:** a trace made elsewhere can be read in Burn. M12 finds the schema, the ids and the views ready for its chains.
- **Harder:** `Chain` is no longer one value, so code that reads chain data for Solana says so (`AdapterChain`).
- **To watch:** a stage or a part is only as good as the file. A wrong label gives a wrong picture that looks sure of itself.
- **Amends:** ADR-021 (entities and amounts on EVM chains), ADR-028 (Ethereum and Optimism can be imported before their configuration tickets), ADR-031 (what the graph reads: EVM transfer columns, `chain`, `map_part`, `map_stage`, `receipts` and statements) and ADR-044 (columns a case gives).
