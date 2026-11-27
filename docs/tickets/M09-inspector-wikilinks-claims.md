# M09 · Inspector, wikilinks, claims

Inspector and Entities views, wikilinks rendered from the index, claims with tiers kept separate, the Unresolved view.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-09-01 · Wikilink remark plugin

- **Goal:** `[[ID]]` and `[[ID|label]]` resolve to entities, notes or receipts.
- **Files touched:** `packages/viewers/src/MarkdownViewer/wikilinks.ts`, `packages/viewers/src/MarkdownViewer/MarkdownViewer.tsx`
- **Depends on:** MarkdownViewer (BW-08-C14), EntityChip (BW-09-C04)
- **Acceptance:** Entity links render as EntityChip (they were plain Links in M8); unresolved links render in the missing style; tests. Plus the Definition of Done.
- **Out of scope:** Link autocompletion
- **Estimate:** S

### BW-09-02 · Claims in notes

- **Goal:** Markdown claim syntax `> [!claim derived 0.8] text ^c-12` with receipts as wikilinks; extractor adds claim nodes and cites/supports edges.
- **Files touched:** `packages/case-model/src/graph/extract/claims.ts`, `packages/viewers/src/MarkdownViewer/claims.ts`
- **Depends on:** BW-04-11, MarkdownViewer (BW-08-C14)
- **Acceptance:** Claims render with tier gutter marks; a claim with no receipt renders the missing style; golden tests. Plus the Definition of Done.
- **Out of scope:** Claim editing UI
- **Estimate:** S

### BW-09-03 · Tier separation test

- **Goal:** Every place that lists claims or receipts groups them as Observed, Derived, Hypothesis in that order and never mixes them in one list.
- **Files touched:** `apps/web/e2e/tiers.spec.ts`
- **Depends on:** ClaimsSection (BW-09-C11), ReceiptsSection (BW-09-C08)
- **Acceptance:** Test fails if any list mixes tiers. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

## Component tickets

### BW-09-C01 · EvidenceTag (atom)

- **Goal:** Marks a claim as observed, derived or hypothesis. Colour plus a letter, so it's never colour-only.
- **Files touched:** `packages/ui/src/atoms/EvidenceTag/{EvidenceTag.tsx,EvidenceTag.module.css,EvidenceTag.test.tsx,EvidenceTag.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C02 · Confidence (atom)

- **Goal:** Confidence 0–1 shown as a two-digit number plus a 4-step bar. Never colour alone.
- **Files touched:** `packages/ui/src/atoms/Confidence/{Confidence.tsx,Confidence.module.css,Confidence.test.tsx,Confidence.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C03 · PropertyRow (molecule)

- **Goal:** A `label : value` pair in the inspector. The value slot takes any atom.
- **Files touched:** `packages/ui/src/molecules/PropertyRow/{PropertyRow.tsx,PropertyRow.module.css,PropertyRow.test.tsx,PropertyRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), CopyableValue (BW-08-C08); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C04 · EntityChip (molecule)

- **Goal:** A clickable entity (wallet, token, tx, program) that opens it in a tab.
- **Files touched:** `packages/ui/src/molecules/EntityChip/{EntityChip.tsx,EntityChip.module.css,EntityChip.test.tsx,EntityChip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Address (BW-08-C02), EvidenceTag (BW-09-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, disabled plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C05 · ReceiptChip (molecule)

- **Goal:** A source reference (OBS-014, a tx signature, a URL). The missing state is dashed and shown in the danger tone.
- **Files touched:** `packages/ui/src/molecules/ReceiptChip/{ReceiptChip.tsx,ReceiptChip.module.css,ReceiptChip.test.tsx,ReceiptChip.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Icon (BW-03-C03), Mono (BW-02-C03), MiddleTruncate (BW-08-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C06 · ClaimRow (molecule)

- **Goal:** One claim: EvidenceTag, text, Confidence, ReceiptChips. Missing receipt shows as a gap.
- **Files touched:** `packages/ui/src/molecules/ClaimRow/{ClaimRow.tsx,ClaimRow.module.css,ClaimRow.test.tsx,ClaimRow.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** EvidenceTag (BW-09-C01), Confidence (BW-09-C02), ReceiptChip (BW-09-C05), Text (BW-02-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus, active, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C07 · PropertiesSection (organism)

- **Goal:** Inspector section: the selected item's properties.
- **Files touched:** `packages/ui/src/organisms/PropertiesSection/{PropertiesSection.tsx,PropertiesSection.module.css,PropertiesSection.test.tsx,PropertiesSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-05-C11), PropertyRow (BW-09-C03), EmptyState (BW-05-C12); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C08 · ReceiptsSection (organism)

- **Goal:** Inspector section: receipts behind the selection, with missing receipts shown as gaps.
- **Files touched:** `packages/ui/src/organisms/ReceiptsSection/{ReceiptsSection.tsx,ReceiptsSection.module.css,ReceiptsSection.test.tsx,ReceiptsSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-05-C11), ReceiptChip (BW-09-C05), Callout (BW-08-C11); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, error, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C09 · BacklinksSection (organism)

- **Goal:** Inspector section: notes and entities linking to the selection.
- **Files touched:** `packages/ui/src/organisms/BacklinksSection/{BacklinksSection.tsx,BacklinksSection.module.css,BacklinksSection.test.tsx,BacklinksSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-05-C11), ListRow (BW-05-C10), EmptyState (BW-05-C12); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C10 · OutlineSection (organism)

- **Goal:** Inspector section: headings of the active Markdown tab.
- **Files touched:** `packages/ui/src/organisms/OutlineSection/{OutlineSection.tsx,OutlineSection.module.css,OutlineSection.test.tsx,OutlineSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-05-C11), ListRow (BW-05-C10); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C11 · ClaimsSection (organism)

- **Goal:** Inspector section listing claims about the selection, in three separate groups: Observed, Derived, Hypothesis.
- **Files touched:** `packages/ui/src/organisms/ClaimsSection/{ClaimsSection.tsx,ClaimsSection.module.css,ClaimsSection.test.tsx,ClaimsSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-05-C11), ClaimRow (BW-09-C06), EmptyState (BW-05-C12); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, loading, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C12 · ReceiptViewer (viewer)

- **Goal:** One transaction or observation receipt: fields, accounts and links to entities.
- **Files touched:** `packages/viewers/src/ReceiptViewer/{ReceiptViewer.tsx,ReceiptViewer.module.css,ReceiptViewer.test.tsx,ReceiptViewer.stories.tsx,index.ts,README.md}`, export line in `packages/viewers/src/index.ts`, `packages/viewers/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** PropertyRow (BW-09-C03), EntityChip (BW-09-C04), ReceiptChip (BW-09-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C13 · Inspector (view)

- **Goal:** Properties, Claims, Receipts, Backlinks and Outline for the current selection. A normal view: it can be moved, stacked, hidden or popped out.
- **Files touched:** `packages/shell/src/views/Inspector/{Inspector.tsx,Inspector.module.css,Inspector.test.tsx,Inspector.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** PropertiesSection (BW-09-C07), ClaimsSection (BW-09-C11), ReceiptsSection (BW-09-C08), BacklinksSection (BW-09-C09), OutlineSection (BW-09-C10); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, loading plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Selecting in Explorer, a tab, a link, GraphView or the map updates it; works inside a popout window. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C14 · Entities (view)

- **Goal:** Wallets, tokens, programs and txs in the case, filterable by kind and tier.
- **Files touched:** `packages/shell/src/views/Entities/{Entities.tsx,Entities.module.css,Entities.test.tsx,Entities.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** ListRow (BW-05-C10), EntityChip (BW-09-C04), SearchField (BW-06-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, loading, empty, error plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; 1,400-row list scrolls at budget; selecting writes the shared selection. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-09-C15 · Unresolved (view)

- **Goal:** Wikilinks and receipts that point at nothing yet, with their sources; click jumps to the source.
- **Files touched:** `packages/shell/src/views/Unresolved/{Unresolved.tsx,Unresolved.module.css,Unresolved.test.tsx,Unresolved.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** ListRow (BW-05-C10), Callout (BW-08-C11), BW-04-15; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all five built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Creating a missing note removes its entry live. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
