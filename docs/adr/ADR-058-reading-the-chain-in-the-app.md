# ADR-058: Reading a wallet from inside the app

- **Status:** accepted 2026-12-31
- **Date:** 2026-12-31
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The desktop app opens a case folder, but only the command line can fill one from the chain. Someone who tries Burn for the first time has a wallet to look at and no case, so the app has to read it for them. That needs an RPC endpoint of theirs, and an endpoint's URL often holds a paid key.

## Decision
1. **It is a tab, not a dialog.** "Read a wallet" opens beside the map (08-guardrails: what needs space is a view). It asks for the RPC URL, a wallet or a transaction, how many of its latest transactions, and where they go.
2. **The app reads as `burn fetch` does.** The Rust side calls the same code in `crates/burn-cli`, so a case made in the app has the same receipts and tables, and `burn verify` checks it the same way.
3. **The URL stays on the Rust side.** The page hands it over once and is told only the provider's name and the network. It is never written into a case, a log or an error. Between runs it is kept in Windows' own password store (Credential Manager), for this user on this computer only, and **Forget** removes it. Where Burn has no such store yet, it is forgotten when the app closes.
4. **The endpoint is checked before anything is read.** Its genesis hash says which network it serves. One that isn't Solana is refused. A remembered one is checked again before the first read of each run.
5. **A new case goes in the `Burn` folder of the user's home folder,** under a name they give. Not in Documents: Windows often keeps that in OneDrive, and a case would be uploaded without anyone saying so. The page gives a name and never a path. A name that is taken is refused, so nothing is written into a case by accident. The wallet can also be added to the case that is open.
6. **It says what it did.** Progress counts transactions read. What couldn't be read is listed as a gap before the case opens. Stopping keeps what was read.
7. **Nothing touches the network until the user presses Read.** No endpoint is built in. Solana's public one is offered by name, and is slow.

## Packages
`keyring-core` 1.1.1 and `windows-native-keyring-store` 1.1.0 (both MIT or Apache-2.0), in the desktop app and on Windows only, pinned exactly. What they need was already there. They are what the `keyring` crate is made of, without its stores for other systems.

## Alternatives considered
- **A settings file.** Any program or backup that reads the user's files would have the key.
- **The whole `keyring` crate.** The same code on Windows, with parts for other systems that Burn doesn't ship for yet.
- **Run `burn.exe` from the app.** A second program to ship and find, its output to parse, and the URL would stand in the process list for any other program to read.
- **Fetch from the page.** The page would hold the key, and the content policy would have to let it reach any address.
- **Ask for a folder each time.** One more window for something that has a sensible answer. "Open a case folder" is still there.

## Consequences
- The desktop app now depends on `burn-cli`, `burn-core` and `burn-chain-solana`, and through them on reqwest and tokio at the versions the command line already uses.
- A wallet's history is the transactions that name the wallet. A token sent to it by someone else often names only its token account, so such a transfer can be missing, as it is with `burn fetch`.
- EVM chains and windows of time are still read from the command line.
