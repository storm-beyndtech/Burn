# ADR-006: Lucide + Material file icons behind our registry, Burn Icons later

- **Status:** accepted; its file icons are superseded by ADR-047 (2026-12-27)
- **Date:** 2026-11-27
- **Deciders:** Storm (Victor Nwachukwu)

## Context
Icons drive the premium feel more than anything else, and mixing sets looks cheap.

## Decision
Lucide (ISC) for every UI icon at stroke 1.5 through `<Icon name>`. Material Icon Theme (MIT) SVG subset for file and folder icons through `<FileIcon path>`. Icons are named by role in one `IconName` union. An optional Burn Icons set (M20) swaps in via the registry.

## Alternatives considered
Codicons (CC-BY-4.0, fine with credit, but a second UI set), vscode-icons (artwork CC BY-SA), Seti (fine, but we prefer Material's coverage), Phosphor (good, but Lucide is already in the preview).

## Consequences
One UI set, one file set, zero mixing, and a custom set later with no call-site changes.
