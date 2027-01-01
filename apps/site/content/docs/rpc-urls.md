---

title: RPC URLs
description: Burn reads Solana through an endpoint you choose. Where to get one, and what Burn does with it.
---

Burn has no server of its own. It reads the chain through a Solana JSON-RPC endpoint, and you bring the endpoint.

## Get one

Most providers have a free plan that is enough to begin with. Sign up, create an endpoint for Solana mainnet, and copy its HTTPS URL. Helius, QuickNode, Triton and Alchemy all work. Burn doesn't prefer one.

Solana's public endpoint, `https://api.mainnet-beta.solana.com`, needs no account. It is slow, and it refuses you when you ask too often. It is fine for trying Burn on one wallet.

For old transactions you need a provider that keeps the whole history. If yours doesn't, Burn reports the read as unavailable.

## Treat it like a password

> [!warning] The URL usually holds your API key. Anyone who has it can use up your plan.

- **In the desktop app** the URL is kept in Windows' own password store, for your user on this computer only. **Forget**, beside the field, removes it. The app's page is told only the provider's name and the network.
- **On the command line** Burn uses the URL for that run and doesn't store or print it. Your shell may keep it in its history, so put it in a variable:

```sh
export SOLANA_RPC_URL="https://…"
burn fetch --chain solana --rpc "$SOLANA_RPC_URL" --case my-case <address>
```

- **For agents** set `BURN_RPC_URL` where `burn-mcp` is started. The agent never sees it.

The URL is never written into a case. You can share a case without giving your key away.

## If it doesn't work

| Burn says                            | Try                                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| It couldn't reach the endpoint       | Check the URL and your connection                                                               |
| The endpoint took too long to answer | Try again, or read fewer transactions                                                           |
| The endpoint isn't Solana            | You pasted the URL of another chain                                                             |
| Some reads are gaps                  | Your plan's limit may be spent. Run the same command again later. What was read is in the cache |
