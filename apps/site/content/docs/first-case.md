---

title: Your first case
description: Open the example case and answer its question. It takes about ten minutes and needs no RPC URL.
---

The repo holds a small made-up case, `examples/twelve-launches`. Twelve tokens launch in five weeks. Each has a different creator, and none of the creators has been seen before. Is it one crew?

## Open it

> [!tip] You need the app or the browser version from [Install](/docs/install/) first.

In the desktop app, press Ctrl+O and pick the `examples/twelve-launches` folder. Opening a case changes nothing in it. Burn opens the same folder the next time.

You see the case's files at the left and the map in the middle.

## Follow the money

1. On the [map](/docs/map/), press play. The case is replayed in the order it happened.
2. Two wallets at the left pay for almost everything. Click `WAL-001`. Its whole trail lights up.
3. The Inspector opens at the right. It says what the wallet paid, to whom, and what the case says about it.

## Find who stands behind the launches

Press Alt+5 for the [campaign view](/docs/campaign/). Each wallet behind more than one launch has a row, with a mark for every launch it is behind.

`WAL-001` is behind eight of the twelve, two or three transfers back, and always before the launch. `WAL-002` is behind two more, but it pays 42 wallets, so Burn marks it as a likely service and sets it aside.

Click a mark to see the transfers that put the wallet there.

## Weigh the evidence

Press Alt+4 for the [proof view](/docs/proof/) and open `HYP-001`, "One crew is behind these launches".

Two of its three supports cite transactions the case holds. The third cites one that isn't there, so it is drawn as a gap and doesn't count. The creator who was paid too late counts against.

So the answer the case supports is: one wallet stands behind eight of the launches. Whether that is one crew is still open. Burn keeps it a [hypothesis](/docs/tiers/), and nothing in the app turns it into a fact.

## See where it is written

Everything you just saw comes from files in the folder. Open `hypotheses/HYP-001.md` from the Explorer, then `data/derived/transfers.csv`. Click an address in the table and the views follow.

## Next

[Read a real wallet](/docs/read-a-wallet/).
