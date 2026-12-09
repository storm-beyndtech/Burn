# ADR-027: The KYLIE replay is the reference implementation

- **Status:** accepted 2026-12-08
- **Date:** 2026-12-08
- **Deciders:** Storm (Victor Nwachukwu)

## Context
The handbook plan is structurally sound (layers, registries, one dockview tree, one knowledge graph), but it builds the inventory from generic parts. The result would be competent rather than distinctive. The KYLIE replay (rugburn-client at `33d4a49`, plus the Burn appearance layer in `burn-replay-study`) already has the identity Burn needs: Rugburn's design language, the case header, the operation map, layer toggles, node hover, the timeline, and the frozen Burn Dark, Rugburn Dark and Rugburn Light themes. The goal is to evolve that prototype's styling, behaviour and language into a forensic workstation, not to build a different app around it.

## Decision
- **The replay defines the look, motion and copy.** Where the replay and a generic default disagree, the replay wins unless an ADR says otherwise.
- **The inventory comes from the replay.** Each 05-components row names its replay source (file and component) and gets a reference capture at 1440 px and 430 px in each frozen theme. The component's acceptance check is visual parity with that capture, plus the inventory's props and states.
- **Tickets port and harden; they don't invent.** A component ticket reads "port `<ReplayThing>` to `@burn/ui`, harden states, tokens, a11y and tests". It doesn't read "build a Thing". New components still need an inventory row first.
- **Themes:** the three frozen replay themes are the baseline set, and Burn Dark is the default. M3's "five built-in themes" becomes "the three frozen themes plus the schema"; more themes come through the M18 importer.
- **Provenance:** rugburn-client is Storm's own code and becomes Apache-2.0 on entry (ADR-024). Every ported file still gets an intake note naming source path, commit and permitted changes. The replay's development adapter hooks are never ported.
- **Public entry:** until the workstation ships, every landing entry point opens the replay case. It doesn't open the archived `/workstation/` pages or the OpenCode-derived shell.

## Alternatives considered
- **Keep building the inventory from scratch:** that's the current path. It meets the structure but not the standard.
- **Ship the replay as the product:** no layout tree, no knowledge graph, no registries. It wouldn't scale to real cases or contributors.
- **Port the replay wholesale:** that drags in Next.js-specific and bundle-specific code and breaks the layer ladder.

## Consequences
- **Easier:** reviews become "does it match the reference?", which is fast and objective. Contributors see the target before they start.
- **Harder:** every port needs a capture set and an intake note up front. Parity tests need stable fixtures.
- **To watch:**
  - Token reconciliation between replay values and `@burn/tokens` (for example ember `#ff751a` vs `#ff6a2b`) has to be settled once, in one ticket, before component ports begin. That ticket is BW-02-13, in M2, so the first screen already uses the replay's values.
  - Fonts follow provenance: Geist and Geist Mono for controls and IDs, Plus Jakarta Sans for the case question.
