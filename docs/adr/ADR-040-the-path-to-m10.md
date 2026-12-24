# ADR-040: The path to M10

- **Status:** accepted 2026-12-18
- **Date:** 2026-12-18
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Storm wants Burn usable for proposals as soon as possible, and M10 is the milestone that makes it so: an agent traces a wallet through Burn, every step budgeted, receipt-backed and reviewable, and the trace appears in the graph. On 2026-12-18, with M4 merged, 146 tickets stood between Burn and M10, about 745 estimated hours. About a third of them build M7's fluid layout, M8's desktop app and M9's file viewers, which a proposal demo doesn't need.

The milestone order itself (10-milestones) is right and stays as it is. The problem is that "Depends on: M7" lines make every M7, M8 and M9 ticket a gate for M10, when only a few of them are.

## Decision
1. **M5, M6 and M10 are built in full.** Verify, the three graph views and the harness are what a proposal shows.
2. **M7, M8 and M9 ship in two parts.** Part 1 holds the tickets that M10 needs, directly or through its dependencies, and it ships before M10. Part 2 holds the rest and ships after M10, before M11. Each part is its own pull request, as 10-milestones allows when Storm asks for an early merge. Ticket IDs don't change.
3. **Part 1 of each milestone:**
   - **M7 (8 of 44):** BW-07-04 command registry, BW-07-09 openers registry, and the components BW-07-C04 Skeleton, C05 Button, C08 ListRow, C09 EmptyState, C10 ErrorState and C11 LoadingState.
   - **M8 (4 of 9):** BW-08-C01 MiddleTruncate, C02 Callout, C03 ReceiptChip and C04 ReceiptsSection.
   - **M9 (18 of 32):** BW-09-01 viewers package, BW-09-06 tier separation test, and the components BW-09-C01 Address, C02 Amount, C04 EvidenceTag, C05 Confidence, C06 PaneHeader, C07 CopyableValue, C10 PropertyRow, C11 EntityChip, C12 ClaimRow, C14 PropertiesSection, C15 BacklinksSection, C16 OutlineSection, C17 ClaimsSection, C18 CodeViewer, C23 ReceiptViewer and C24 Inspector.
4. **BW-09-01 depends on BW-07-09**, the openers registry it plugs into, instead of on all of M7.
5. **The order of work** is M5, M6, M7 part 1, M8 part 1, M9 part 1, M10, then the part 2 of M7, M8 and M9.
6. **The demos change with it.** After M9 part 1 you can show the Inspector, claims with tiers kept apart, and receipts with their verify status, driven by selection. Linked notes, the palette, the fluid layout and the desktop app come with the part 2 milestones.
7. **Nothing else changes.** The Definition of Done, the ticket scope and the replay as the reference (ADR-027) apply to every ticket in both parts.

## Amendment, 2026-12-24: two more tickets in M9's part 1
- **BW-09-02 CodeMirror skin:** BW-09-C18 CodeViewer is drawn with it, so it can't wait for part 2.
- **BW-09-07 The Inspector in the workspace:** point 6 promises the Inspector in the demo, and no ticket put it in the app.

## Consequences
- About 91 tickets and 490 estimated hours stand before M10, down from 146 and 745.
- M5's BW-05-11 to BW-05-14 needed the record and event identity rules accepted as an ADR first: [ADR-032](ADR-032-identity-and-coverage.md), drafted in the M4 review and accepted on 2026-12-18. They are the last M5 tickets.
- Until the part 2 milestones ship, cases open in the browser through the M4 folder adapter, not in a desktop app, and views open through the workspace host without the palette or saved layouts.
- The EVM drafts (ADR-038) wait until after M10. The case model keeps the two-chain rule, so adding Base then doesn't redo M5 or M6.

## Alternatives considered
- **Build M7 to M9 in full before M10.** This is the plan as written. It is rejected because it puts about 255 hours of work a proposal doesn't need ahead of the agent harness.
- **Renumber the parked tickets into a new milestone.** This is rejected because it changes ticket IDs that other docs cite, for no gain over shipping each milestone in two parts.
