---

title: The graph
description: Everything in the case at once, with wallets, transfers, notes, claims and the links between them.
---

The map shows money. The graph shows the whole case: which note mentions which wallet, which claim cites which transaction, and which parts of the case touch at all.

## Global and Local

**Global** is everything. **Local** is what is around the selection, one to three steps out. Use Local when a case is large and you care about one wallet.

## Read it

- A larger dot has more links.
- A wallet has the colour of its job, as on the map.
- Money is the ember. Other links are quieter.
- Solid is observed, dashed is derived, dotted is a hypothesis, as everywhere in Burn.
- Two dots drawn close together share a hub. Closeness says nothing else.

Point at a dot and its neighbours stay bright while the rest goes quiet.

## Filter it

Open the panel at the top right to keep some kinds of node or link, some tiers, or links above a confidence. You can also colour groups of your own:

| Write          | To colour          |
| -------------- | ------------------ |
| `kind:wallet`  | Every wallet       |
| `id:OBS-001`   | One record         |
| `label:Backer` | What has that name |

## Move things

Drag a dot and what hangs from it follows. **Re-layout** starts over. **Focus** brings the selection to the middle. Nothing else moves the view on its own.

## Names that lead nowhere

If a note links to something the case doesn't have, the name stays in the graph as unresolved. That is often a typo, or a file you still have to add.
