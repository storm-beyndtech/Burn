# Reference captures

BW-03-10. Parity references for the port tickets (ADR-027): each replay part that has a 05-components row, captured from the pinned replay in Burn Dark, Rugburn Dark and Rugburn Light at 1440 and 430 px. The sources, and what each port takes from them, are in [the replay reference intake note](../../docs/intake/replay-reference.md).

The images live in `apps/workshop/__reference__/<inventory row>/<theme>-<width>.png`, for example `Inspector/rugburn-light-430.png`. A port ticket compares its stories against its row's folder.

## Running it

It needs the pinned replay and the replay study's proxy, which applies the Burn appearance layer. It is not part of CI.

1. In `rugburn-client` at `33d4a494e63102994a26e6a3d89f3afa01974691`, run `npm run dev -- --hostname 127.0.0.1 --port 3100`.
2. In `burn-replay-study`, run `node server.mjs`. The proxy listens on `http://127.0.0.1:4619`.
3. From the repo root:
   - `pnpm exec playwright test -c tools/reference-captures/playwright.config.ts` checks that the replay still reproduces every reference within the visual-test threshold (0.1% of pixels, 13-contributing);
   - add `--update-snapshots=all` to write them again.

The references were taken on Windows in Playwright's Chromium. Re-run on the same platform: text rasterises differently on Linux.

## What a capture shows

- **States.** Each row lists the replay state that shows it in `captures.ts`: the replay as it opens, a rail pane, the wallet the map's keyboard walk reaches first (WAL-010, the funding origin) in the inspector, that wallet pinned, its note tied to the case, the Pinned pane, or the theme menu.
- **Widths.** A row the replay hides at a width (the status line and the hypotheses pane at 430 px) is checked to be hidden there instead of captured.
- **Kept still.** Reduced motion, no pointer hover, the faces each state brings into use loaded, and finished animations. Two things are held still on purpose: the study's animated rail-foot mark is hidden (its place kept), and the replay's `ws-in` entry slide is turned off so the drawer's sections show their end state.
- **Shared elements.** Some rows share one element because the replay draws them as one: the layer bank is the Toolbar, FilterPanel and FilterGroup; the drawer's list is the PropertiesSection and its PropertyRows; the status line is the StatusBar and its item.

## Not captured

- Rows whose replay counterpart only shows on hover or in native `title` tooltips: Tooltip, VizTooltip.
- Kbd (the layer keys are hidden in the Burn layer), Link (the evidence-room link is hidden), EvidenceTag, BacklinksSection and Callout (outside the workstation states captured here, or in the evidence room, which the appearance layer does not theme).

## Case data

The captures show the KYLIE replay as published. Storm approved using it for these references on 2026-12-11. The tool copies no case data; the replay serves it.
