# M15 · Guided novice mode

Start mode: paste a wallet or token, guided first pass, plain-language explanations, next-step empty states, synthetic sample case, glossary.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-15-01 · Start mode preset

- **Goal:** A fifth mode for first-time users: QuickStart and Guide in the centre, Inspector with the Explain section on the right, Explorer hidden.
- **Files touched:** `packages/shell/src/modes/start.json`
- **Depends on:** BW-13-01
- **Acceptance:** First launch with no case opens Start mode; switching to Investigate keeps whatever the guide opened. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-15-02 · Address detection and first pass

- **Goal:** Paste a wallet or token: detect kind (base58 length, on-curve check, mint lookup), then run the bundled `first-pass` trace (funders, top counterparties, holdings, timing) with the cost shown first.
- **Files touched:** `packages/case-model/src/traces/first-pass.json`, `packages/shell/src/start/detect.ts`
- **Depends on:** BW-11-06, BW-11-07
- **Acceptance:** Detection tests for wallet, token, tx signature and garbage input; first pass on the sample case costs 0 credits. Plus the Definition of Done.
- **Out of scope:** Picking pivots for the user beyond the template
- **Estimate:** S

### BW-15-03 · Sample case and walkthrough

- **Goal:** A small synthetic sample case (about 30 wallets, one funding pattern, one claim of each tier) and a guide script that walks through it step by step.
- **Files touched:** `packages/fixtures/sample-case/**`, `packages/fixtures/sample-case/guide.json`
- **Depends on:** BW-04-05
- **Acceptance:** Generated from a seed; contains no real addresses (generator asserts every address is synthetic); guide steps all resolve. Plus the Definition of Done.
- **Out of scope:** Real case data of any kind
- **Estimate:** S

### BW-15-04 · Glossary data

- **Goal:** About 40 plain-language terms (funder, sibling wallet, fee payer, wrapped SOL, bundle, sniper, rug pull, LP, mint authority, observed, derived, hypothesis, receipt, confidence…) in `glossary.json`, linked from GlossaryTerm.
- **Files touched:** `packages/shell/src/glossary/glossary.json`
- **Depends on:** none
- **Acceptance:** Every term has a one-line and a short definition; a test checks every GlossaryTerm id exists. Plus the Definition of Done.
- **Out of scope:** Translations
- **Estimate:** S

### BW-15-05 · Signal explanations

- **Goal:** `signals.json`: for each signal the app shows (shared fee payer, exact-amount funding, co-timed buys…), a plain-language line, what it doesn't prove, and the tier it usually supports.
- **Files touched:** `packages/shell/src/explain/signals.json`
- **Depends on:** BW-15-04
- **Acceptance:** Every signal id used by pivots and views has an entry (test); wording reviewed by Storm. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

### BW-15-06 · Empty-state copy catalog

- **Goal:** Every view's empty state names the next step and offers it as an action (e.g. Explorer: 'Open a case folder or start with the sample case').
- **Files touched:** `packages/shell/src/empty-states.ts`
- **Depends on:** EmptyState (BW-07-C09)
- **Acceptance:** Test renders every registered view empty and checks it has a title, a next step and an action. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** XS

### BW-15-07 · Novice walkthrough test

- **Goal:** Playwright: first launch → Start mode → paste a sample-case wallet → guided first pass → open a glossary term → finish the walkthrough.
- **Files touched:** `apps/web/e2e/novice.spec.ts`
- **Depends on:** BW-15-02, BW-15-03, BW-15-04
- **Acceptance:** Passes with no network access. Plus the Definition of Done.
- **Out of scope:** anything not named above
- **Estimate:** S

## Component tickets

### BW-15-C01 · GlossaryTerm (atom)

- **Goal:** Dotted-underline term with a one-line tooltip definition; click opens it in the Glossary view.
- **Files touched:** `packages/ui/src/atoms/GlossaryTerm/{GlossaryTerm.tsx,GlossaryTerm.module.css,GlossaryTerm.test.tsx,GlossaryTerm.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/atoms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** tokens; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, focus plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-15-C02 · QuickStart (molecule)

- **Goal:** Paste a wallet, token or tx: detects the kind, shows it, and offers 'Start first pass' with its cost.
- **Files touched:** `packages/ui/src/molecules/QuickStart/{QuickStart.tsx,QuickStart.module.css,QuickStart.test.tsx,QuickStart.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** TextInput (BW-06-C03), Button (BW-07-C05), Address (BW-09-C01), Amount (BW-09-C02); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, focus, loading, error, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-15-C03 · GuideStep (molecule)

- **Goal:** A step in a guided walkthrough: number, title, plain explanation, action, done mark.
- **Files touched:** `packages/ui/src/molecules/GuideStep/{GuideStep.tsx,GuideStep.module.css,GuideStep.test.tsx,GuideStep.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), Button (BW-07-C05), Icon (BW-03-C03); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, active, disabled plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-15-C04 · SignalExplainer (molecule)

- **Goal:** Next to a signal: what it means in plain words, what it doesn't prove, usual tier, glossary links.
- **Files touched:** `packages/ui/src/molecules/SignalExplainer/{SignalExplainer.tsx,SignalExplainer.module.css,SignalExplainer.test.tsx,SignalExplainer.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/molecules/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** Text (BW-02-C02), EvidenceTag (BW-09-C04), GlossaryTerm (BW-15-C01); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, hover, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; fully keyboard operable with a visible focus ring. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-15-C05 · ExplainSection (organism)

- **Goal:** Inspector section in Start mode: plain-language explanation of the selection's signals and the next suggested step.
- **Files touched:** `packages/ui/src/organisms/ExplainSection/{ExplainSection.tsx,ExplainSection.module.css,ExplainSection.test.tsx,ExplainSection.stories.tsx,index.ts,README.md}`, export line in `packages/ui/src/organisms/index.ts`, `packages/ui/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SectionHeader (BW-06-C06), SignalExplainer (BW-15-C04), Button (BW-07-C05); scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty, loading plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-15-C06 · Guide (view)

- **Goal:** The guided walkthrough for the sample case or a first pass, step by step.
- **Files touched:** `packages/shell/src/views/Guide/{Guide.tsx,Guide.module.css,Guide.test.tsx,Guide.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** GuideStep (BW-15-C03), QuickStart (BW-15-C02), BW-15-03; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Completing the sample walkthrough leaves the user in Investigate mode with the case open. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S

### BW-15-C07 · Glossary (view)

- **Goal:** Searchable glossary of terms, linked from every GlossaryTerm.
- **Files touched:** `packages/shell/src/views/Glossary/{Glossary.tsx,Glossary.module.css,Glossary.test.tsx,Glossary.stories.tsx,index.ts,README.md}`, export line in `packages/shell/src/views/index.ts`, `packages/shell/package.json` only to add a library this component wraps, with the ADR that covers it (02-architecture, library table)
- **Depends on:** SearchField (BW-07-C14), ListRow (BW-07-C08), BW-15-04; scaffolder BW-02-06; workshop BW-02-05
- **Acceptance:** Stories for default, empty plus `AllStates`; visual snapshot passes in all three built-in themes at 1x and 2x; a11y addon reports zero violations; unit tests cover each prop in 05-components; README spec filled from the template; stylelint and boundary lint clean; Opening a term from a GlossaryTerm scrolls to it. Plus the Definition of Done.
- **Out of scope:** Using it inside a view or chrome (that's a concern ticket); new tokens (open a token ticket); props or variants not in 05-components
- **Estimate:** S
