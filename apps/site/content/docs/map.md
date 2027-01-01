---

title: The map
description: Who did which job, and where the money went, read from left to right.
---

Wallets stand in columns by how many transfers it took for money to reach them. Those that send money first are at the left. The layout is worked out from the case, so the same case always gives the same map.

## What the shapes mean

| Mark                            | Means                                                                    |
| ------------------------------- | ------------------------------------------------------------------------ |
| :disc: Filled disc              | Money comes in here, or the trail ends here                              |
| :square: Filled square          | It collects from many                                                    |
| :ring: Ring                     | It passes money on, or pays out                                          |
| :dashed-ring: Dashed ring       | No single job fits                                                       |
| :crowd: Small dots in a capsule | A crowd: six or more wallets with the same job and the same first funder |

A job is worked out from how many wallets it received from and paid. It is never something the chain says. Point at a wallet and the tooltip gives the rule that chose it.

A larger mark deals with more wallets.

## What the lines mean

| Line                          | Means                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| :solid: Solid                 | Observed on the chain                                                                          |
| :dashed: Dashed               | Derived                                                                                        |
| :dotted: Dotted               | A hypothesis                                                                                   |
| :short: Fainter, short dashes | Reported: the case gives this transfer but names no transaction for it, so nobody can check it |

Who paid a fee, signed or co-signed is not money. Those are layers of their own, off at first. Press `1` to `5` to switch layers.

## Follow a trail

Click a wallet. Burn lights where its money could have come from and gone on to. The dates count: a payment made before the money arrived isn't on the trail. It says money could have run this way, not that the same money did.

Click a capsule to zoom to its wallets.

## Replay it

Press play. The case runs in the order it happened. A long wait is shortened so you don't sit through it, and a burst of seconds opens up. What hasn't happened yet waits as a ghost in its place.

A transfer with no date is always shown, and a line at the top left says how many there are. A day with no time is placed on that day, and Burn says that no time is given.

## Move things

Drag a wallet to move it. Drag the empty canvas to move the view. **Re-layout** puts everything back. Where you put a wallet is never evidence, and it isn't written into the case.

## Large cases

From far off, crowds are one capsule and the links between two groups are one ribbon. A case with more than 3,000 transfers between wallets has ribbons at every zoom, and single lines only for what you pick.
