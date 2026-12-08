# 17 · Guided novice mode (M15)

This is for someone with no idea how on-chain investigation works who wants to look into a wallet or a token. The aim is a useful first pass in a couple of minutes, with every signal explained in plain words, and nothing that pretends to be more certain than it is.

## The Start mode

```
┌──────────────────────────────────────────────────────────────────────────┐
│ TitleBar                                                [Start] mode     │
├──┬──────────────────────────────────────────────┬────────────────────────┤
│A │ QuickStart                                   │ Inspector              │
│  │ ┌──────────────────────────────────────────┐ │  Explain               │
│  │ │ Paste a wallet, token or transaction     │ │  "This wallet got 2.002│
│  │ └──────────────────────────────────────────┘ │   SOL from a wallet    │
│  │ Detected: wallet ✓   Start first pass (0 cr) │   that funded 16 others│
│  ├──────────────────────────────────────────────┤   the same way."       │
│  │ Guide                                        │  What it doesn't prove │
│  │ 1 ✓ Who funded it                            │  Usual tier: derived   │
│  │ 2 ▸ Who else was funded the same way         │  Next: open Siblings   │
│  │ 3   When it was active                       │                        │
│  │ 4   What to write down                       │                        │
├──┴──────────────────────────────────────────────┴────────────────────────┤
│ StatusBar · credits 0 / 200                                              │
└──────────────────────────────────────────────────────────────────────────┘
```

Start is a normal mode, so everything in it is a view and can be moved or hidden like any other. First launch with no case opens it.

## The flow

1. **Paste.** QuickStart detects what was pasted: wallet, token mint, tx signature or invalid. It explains the detection in one line.
2. **First pass.** "Start first pass" runs the bundled `first-pass` trace (funders, top counterparties, holdings, timing pattern). The cost estimate is shown before it starts, and the sample case costs 0.
3. **Guide.** Each finished step becomes a GuideStep with a plain-language summary and one suggested next action.
4. **Explain.** Selecting anything shows the Inspector's ExplainSection: what the signal means, what it doesn't prove, and the tier it usually supports, with GlossaryTerm links.
5. **Graduate.** Finishing the guide switches to Investigate mode with the case open and the guide's results already in the analyst log.

## Content that ships with it

| File | What | Rules |
|---|---|---|
| `packages/fixtures/sample-case/` | A small **synthetic** case: about 30 wallets, one funding pattern, one claim of each tier, one missing receipt | Generated from a seed. The generator asserts every address is synthetic. No private case data |
| `sample-case/guide.json` | The walkthrough steps for the sample case | Every step's target must resolve (tested) |
| `shell/src/glossary/glossary.json` | About 40 terms with a one-line and a short definition | Every GlossaryTerm id must exist (tested) |
| `shell/src/explain/signals.json` | For each signal: a plain line, what it doesn't prove, the usual tier | Every signal used by pivots and views needs an entry (tested). Storm reviews the wording |
| `shell/src/empty-states.ts` | The empty state of every view: a title, the next step, an action | Every registered view is tested empty |

Starter glossary terms:

| Area | Terms |
|---|---|
| Wallets and funding | funder, sibling wallet, fee payer, hot wallet, collection wallet, hub |
| Tokens and markets | wrapped SOL, bundle, sniper, rug pull, liquidity pool (LP), mint authority, freeze authority, dev wallet |
| Evidence | observed, derived, hypothesis, receipt, confidence, claim |
| Analysis | timing pattern, exact-amount funding, co-timed buys |

## Writing rules for explanations

- **Plain words first, the term second:** "This wallet paid the fees for 1,400 others (it's a *fee payer*)".
- **Numbers carry the weight.** Say how many, how much and how fast, with no adjectives like "massive" or "suspicious".
- **Always say what it doesn't prove.** A shared fee payer is not the same as one person.
- **Use the tier word.** Say observed, derived or hypothesis, and never "confirmed" unless it's an observed on-chain fact.
- **No identity claims.** The UI never names a person or entity behind a wallet.

## Empty states say the next step

| View | Empty state |
|---|---|
| Explorer | "No case open. Open a case folder, or try the sample case." [Open folder] [Open sample case] |
| GraphView | "Nothing selected. Select a wallet to see its neighbourhood, or switch to Global." [Global] |
| Inspector | "Select anything to see what we know about it." |
| Entities | "No entities yet. Paste a wallet in Start to begin." [Go to Start] |
| SavedQueries | "No saved queries. Run a pivot and choose Save as query." |
| AnalystLog | "Nothing logged yet. Every pivot and claim change shows up here." |

## How an expert and a novice see it

- **The expert** gets pivots, traces, tiers, receipts, the cost meter and a log that holds up in review, and can hide the guide.
- **The novice** gets one input, a guided first pass, explanations beside every signal and a safe sample case. The same tools are there when they're ready.
