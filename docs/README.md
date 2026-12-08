# Burn Workstation handbook

This is the single source of truth for building the Burn Workstation, the IDE-style investigation app for Rugburn. Agents and humans both work from these docs. If something isn't written here, it isn't decided yet. Ask, or open a PR to the handbook first.

## How to use this

- **Picking up work?** Read [12-agent-rules](12-agent-rules.md), take a ticket from [11-task-catalog](11-task-catalog.md), and stick to the files it names.
- **Building a component?** The inventory in [05-components](05-components.md) gives its props and states, [03-folder-structure](03-folder-structure.md) gives the files and import rules, and [04-design-tokens](04-design-tokens.md) gives every value you're allowed to use.
- **Something feels off?** Check [08-guardrails](08-guardrails.md). It covers the fence, density, motion and the perf budgets.
- **Wondering if something is a panel or a drawer?** It's always a view in the layout tree. See [fluid layout](02-architecture.md#fluid-layout).
- **Need to defend a choice?** See [15-defend-it](15-defend-it.md) and the [ADRs](adr/).

## Contents

| # | Doc | What it answers |
|---|---|---|
| 01 | [Vision](01-vision.md) | What we're building, for whom, and why from scratch |
| 02 | [Architecture](02-architecture.md) | Packages, layers, the knowledge graph, the fluid layout, data flow, registries |
| 03 | [Folder structure](03-folder-structure.md) | The exact tree, file conventions, naming, import boundaries |
| 04 | [Design tokens](04-design-tokens.md) | Every colour, size, space, radius, motion and z value |
| 05 | [Components](05-components.md) | All 117 components: purpose, props, states |
| 06 | [Icons](06-icons.md) | Lucide, Material file icons, the registry, Burn Icons spec |
| 07 | [Themes](07-themes.md) | Theme format, built-in themes, the importer |
| 08 | [Guardrails](08-guardrails.md) | Fixed chrome and fluid workspace, the fence, density, motion, perf budgets, fixtures |
| 09 | [Visualization](09-visualization.md) | Projections over the index, Graph View, the chart views, work modes |
| 10 | [Milestones](10-milestones.md) | The 24 milestones in order, and what moved |
| 11 | [Task catalog](11-task-catalog.md) | 264 tickets, the ticket template, Definition of Done (and the staged M1 DoD) |
| 12 | [Agent rules](12-agent-rules.md) | The rules every agent and human follows (also `AGENTS.md`) |
| 13 | [Contributing](13-contributing.md) | Setup, commands, PR flow, review checklist |
| 14 | [Release](14-release.md) | CI, previews, web deploy, desktop builds, signing |
| 15 | [Defend it](15-defend-it.md) | The pitch, the ADR list, likely interview questions |
| 16 | [Analyst workflows](16-analyst-workflows.md) | Pivots, saved queries, traces, cost meter, analyst log, claims and receipts |
| 17 | [Guided mode](17-guided-mode.md) | Start mode for novices, sample case, glossary, explanations |

Also here: [adr/](adr/) holds the architecture decision records, [tickets/](tickets/) has one file per milestone, and [templates/](templates/) has the ticket, component README, intake note and ADR templates.

## Changing the handbook

The handbook changes by PR, like code. A PR that changes a decision also changes or adds an ADR. The generated files (`05-components.md` and `tickets/*.md`) are built from the inventory and ticket data, so edit the data, not the output.
