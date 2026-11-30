# BW-02-03 lint proofs

`pnpm lint:boundaries` builds the token exports, audits dependency-cruiser's
TypeScript coverage, and runs the negative and positive fixtures. `pnpm lint:styles`
checks real CSS with the shared token-only configuration. Both run in `pnpm check`.

## Fail closed

The boundary command inspects the JSON report rather than trusting a reporter's
process exit code. It rejects:

- a compiler outside the approved TypeScript 6.x line;
- an unsupported-transpiler or skipped-TypeScript diagnostic;
- a discovered TypeScript file missing from the report;
- an unresolved import from TypeScript, or an unresolved TypeScript target from JS;
- an invalid report or any non-informational boundary violation.

CSS asset imports are not classified as TypeScript sources. Installed dependencies
are reported but not recursively followed. Source coverage excludes only generated
and dependency directories, never production TypeScript.

## Fixture contract

Every configured boundary/library rule must have a deliberate violating fixture.
The runner also proves acyclic molecule composition, the permitted atom imports and
application barrel imports remain valid. Type-only upward imports are tested too.

Separate checks exercise the production CLI against an actual layer violation and
an actual unresolved `.ts` import; both must exit 1. Guard cases cover unsupported
compilers, skipped diagnostics, incomplete coverage and invalid reports.

Biome fixtures use copies of the real configuration to check icon/deep-import
fences and their allowed wrapper locations. CSS cases reject raw and mixed values
and verify ordinary token-based declarations still pass.

Storm approved a narrow grammar-only allowance: border/outline style keywords in
those shorthands and style properties, `/` in the font shorthand, and permitted
transition property names. These are not colour, size or duration exceptions.
Fixtures reject using them in the wrong properties and reject mixed raw values.

Generated fixture projects live only in this directory's ignored `test-results/`.
They contain synthetic imports and deliberate lint violations, not application
components or case data.

## Local acceptance and Definition of Done

- [x] 1. Scope manually audited against BW-02-03, including the approved compiler
      pin and standing intake/lockfile exceptions. Automated scope check awaits BW-02-12.
- [ ] 2. `pnpm check`, `pnpm build` and `pnpm e2e` pass locally; CI awaits an
      authorised push and PR.
- [x] 3–8. Not applicable: no UI, interactions, data views or performance paths.
- [x] 9. Rule/fixture documentation and compiler approval recorded; existing
      ADR-001, ADR-005 and ADR-014 cover these dependencies.
- [x] 10. Synthetic lint fixtures only; no private data, unticketed TODOs,
      console logging or unexplained lint suppression.
- [x] 11. Verified `e1e50d3` has the required author and ticket commit subject.
- [ ] 12. PR/preview pending authorisation; UI screenshots not applicable.
- [x] 13. Not applicable: no new view.

Handbook issues: 11-task-catalog's intake wording still mentions only M1's local
prerequisite exception; current 12-agent-rules permits verified same-milestone
prerequisites. The architecture table allows dockview in shell/layout while
BW-02-03 and BW-02-08 fence the React import to Workspace; this rule follows the
ticket-specific fence. No handbook files were changed.

## Compiler pin

TypeScript is pinned to 6.0.3 with Storm's approval. dependency-cruiser 18.9.0 cannot
use TypeScript 7.0's API and otherwise skipped the TypeScript sources. An upgrade
out of 6.x requires a separate ticket after compatible cruiser support ships; see
`docs/intake/compiler-compatibility.md`. ADR-001, ADR-014 and ADR-005 document the
compiler and lint-tool choices.
