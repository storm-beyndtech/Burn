---

title: Finding your way round
description: One case, many views. Pick something in one and every view follows.
---

## The parts of the window

| Part         | What it holds                                                      |
| ------------ | ------------------------------------------------------------------ |
| Title bar    | The open case, with the buttons that open a case and read a wallet |
| Activity bar | The views, at the left edge                                        |
| Workspace    | Everything else. Every view is a panel you can move                |
| Status bar   | The theme in use. Click it to change it                            |

The files, the map and the Inspector start in the usual places. None of them is fixed there.

## One selection

Click a wallet on the map and it is picked in the graph, the timeline, the campaign and the Inspector too. The same goes for a transaction, a claim or an agent's call. Shift adds to the selection, Ctrl takes one thing in or out of it, and Escape clears it.

The clock is shared as well. Play the map and the timeline's head moves with it. Drag across the timeline and the map and the graph keep only what happened in that span.

## The Inspector

It opens at the right when something is picked, and goes away when nothing is. For a wallet it shows:

- what it is, and the job it did
- what it received and sent, and with whom
- the claims about it, observed first, then derived, then hypotheses
- where the case mentions it

Totals are exact and of one asset. Transfers that two files record differently, and transfers with no signature, are left out of the total and counted in words.

## What is on the chain

The Entities view lists every wallet, token, program and transaction in the case. Type a name, an address or a job. `collects` finds every wallet that collects. Under **Missing** are names your notes use that the case has nothing for.

## Move things

Drag a panel by its tab to put it beside, above or on top of another. You can split a group, maximise one panel, float it over the rest, or move it to a window of its own for a second screen. The [shortcuts](/docs/shortcuts/) do the same from the keyboard.

Ctrl+Alt+Z undoes a change to the layout. Burn remembers the layout for the next time.

## Themes

Burn comes in three: Burn Dark, Rugburn Dark and Rugburn Light. Click the name in the status bar, or press Ctrl+K and type "theme".
