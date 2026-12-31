# TimelineView

**Layer:** viz · **Ticket:** BW-06-C18 · **Milestone:** M6

## Purpose

The case's events on a time axis, ported from the replay's dock clock (09-visualization; rugburn-client `case-workstation.tsx` and `case-workstation.css`, `.ws-clock`, at `33d4a49`). Its lanes share one axis in UTC:

- **Observations**: the replay's markers. Each is a 9px ring in the derived colour on the strong-line rail. An active marker (selected or hovered) is ringed in the text colour and grows by half. Its name stands beside it where there is room before the next.
- **Statements** (ADR-046): what someone said in public, at the time the case gives. The same marker as a square on its corner, ringed in the muted text colour, for nobody read it from a chain. Its tooltip says who said it. The lane shows only when the case has statements.
- **Transfers**: a bar every 4px, as tall as the transfers under it, in grey and with room between them. The selected or hovered wallets' share of each bar is lit over it.
- **Agent runs**: one thin span per tool call from `agent-runs.jsonl` (ADR-021), under the wallets, with its tool and result on hover. The lane shows only when the case has runs.
- **Wallets** (BW-06-55): with room to spare, a line for each of the busiest wallets, as many as fit, and always the selected ones. A line runs from the wallet's first transfer to its last, and the lines stand in the order the wallets appear, so who came first reads down the view. A link runs to where a line starts from the line of whoever paid it first, when that wallet is shown too. The dot by a name is the wallet's job, as the map gives it.
  - What it received stands above its line and what it sent below. A bar is as tall as the largest transfer under it, by the root of its share of a full bar of the same asset. A bar is full at the amount 95% of the transfers stay under, so one giant doesn't flatten the rest. The heights are for comparing; the tooltip has the amount.
  - Bars are grey until the wallet is picked or pointed at. Then they take the colours of money, green in and coral out. One wallet is read at a time.

A lane with nothing in it isn't drawn.

**It grows with its panel** (BW-06-39). Under 120px it is a strip: the density, the markers, the clock and the axis, without lane names; observations and statements share one rail there (BW-06-63). Taller, the lanes get their names, and then the wallets get theirs. The Workspace's Expand and Full screen buttons give it the room.

**Transfers with no signature** (ADR-031, amendment 12) are drawn fainter in the bars of the case and of each wallet, and the counts say how many there are.

**Dust** (ADR-046) is short and never coloured in the wallet lanes and faint in the bars of the case, the counts say how much there is, and it makes no wallet busy.

**An elastic axis.** Time is placed by the case's elastic clock (BW-06-26), as the replay's is: a burst of seconds opens up, and a wait that is long for this case folds into a hatched band named by its length (`2d`). Ticks are evenly spaced on screen, not in time, so read their labels. A label that would touch the last is left out, and so is one for a wait under 10px wide. The density is transfers per bar of the clock.

**One clock, shared.** The replay's head, a 2px ember line with an 8px dot on top, stands at the selection store's `cursor` (BW-06-20). Playing or stepping the map moves it. A click on the chart moves the clock there, and the map follows. Picking an observation moves the clock to it, as the replay's markers do. A `null` cursor is the whole case, and the head stands at its end.

**Brushing.** Dragging across the chart outlines a span, and letting go sets the shared time window, which the map, the graph, the Sankey and the heatmap filter to (09-visualization). A press that moves less than 4px is a click, not a brush. The window shows as a band under the lanes, the counts say how many transfers and observations fall in it, and a FilterChip above the chart names it in UTC and clears it. Escape clears it too.

The view reads the timeline projection (BW-06-04) and writes only the shared store: the selection, the hover, the time window and the cursor.

## Props

| Prop        | Type                  | Default             | Notes                                                                     |
| ----------- | --------------------- | ------------------- | ------------------------------------------------------------------------- |
| `index`     | `CaseIndex \| null`   | required            | The case's index; `null` while it loads                                   |
| `error`     | `string \| null`      | `null`              | Why the case couldn't be read; shown instead of the chart                 |
| `runs`      | `readonly AgentRun[]` | none                | The case's agent runs, which aren't in the index; their lane shows if any |
| `store`     | `SelectionStore`      | the session's store | The shared selection, hover, time window and replay clock                 |
| `className` | `string`              | –                   | On the root                                                               |

`windowLabel([from, to])` is exported too: how the chip names a window, the day once when both ends share it.

## States

| State   | Looks like                                                    | Story     |
| ------- | ------------------------------------------------------------- | --------- |
| default | Counts and the window's chip on top, the lanes and axis below | `Default` |
| loading | "Loading the case…", busy                                     | `Loading` |
| empty   | "This case has no dated events yet."                          | `Empty`   |
| error   | Why the case couldn't be read                                 | `Error`   |

`Strip` is the view as it opens and `Expanded` has room for the wallets. `Clock` shows the head on 20 August with the first observation picked, `Waits` a case of bursts with its waits folded, and `Window` a brushed window from July to mid-September. `AllStates` stacks the four states. The stories use a slice of the launch desk: every 200th transfer, the transfers of its transaction notes (which place three of its observations), those notes and three agent runs. The whole desk belongs to the perf harness (BW-06-16).

## Keyboard

- The chart's clock is one Tab stop, a slider: the arrow keys move the clock a hundredth of the clock, Shift or Page Up and Page Down a tenth, Home and End go to the ends.
- The observations are one Tab stop, as a toolbar's buttons are: Left and Right move between them, Home and End go to the ends, Enter or Space picks one (Shift adds, Ctrl or Cmd toggles) and moves the clock to it. Focus shows it as the hover in every view, with its tooltip.
- The statements are one Tab stop too, with the same keys.
- Escape clears the time window.

Brushing is by pointer only for now. The window can be cleared by keyboard from the chip or with Escape.

## Accessibility

The root is a group named `Timeline`, and the chart a group named by the span it covers. The clock is a slider named `Case clock`. Its value is the cursor in milliseconds, and its value text is the time in UTC and how to brush. Each observation is a pressed button named by its title and time. A new window is announced politely by its label.

## Motion

An active marker grows over `--motion-panel` (140ms), and at once under reduced motion. Nothing else moves.

## Tokens used

`--surface-0`, `--surface-2`, `--text`, `--text-muted`, `--text-faint`, `--text-sm`, `--text-xs`, `--font-mono`, `--numeric`, `--control-md`, `--space-0` to `--space-4`, `--space-half`, `--border-width`, `--border-strong`, `--ember` (the head only), `--map-node`, `--map-node-selected`, `--job-money-in`, `--job-pays-out` and the other job colours, `--opacity-disabled`, `--font-ui`, `--evidence-derived`, `--selection-bg`, `--accent`, `--focus-ring`, `--focus-width`, `--motion-panel`, `--ease`, and the axis's, tooltip's and chip's own.

## Do / don't

- Do: give it the case's agent runs; the index doesn't hold them.
- Do: let the store keep the window and the clock, so every view filters and follows together.
- Don't: start playing from here. Play stays in the map's dock (BW-06-20).
