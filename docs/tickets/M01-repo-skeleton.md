# M01 · Repo skeleton

Empty monorepo with lint, typecheck, tests, CI and the handbook. Covered by BRIEF-01 as one PR (the only multi-ticket PR).

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

### BW-01-01 · Workspace, Turbo and TypeScript base

- **Goal:** pnpm workspace, Turbo pipelines and a strict shared tsconfig.
- **Files touched:** `package.json`, `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `.npmrc`, `.nvmrc`, `.editorconfig`, `.gitignore`, `packages/.gitkeep`, `pnpm-lock.yaml`
- **Depends on:** none
- **Acceptance:** `pnpm i` works on a clean clone; `pnpm typecheck` runs (no packages yet = passes); versions follow the policy in 12-agent-rules (latest stable within React 19, Node 22, pnpm 9; exact pins). The full `pnpm check` is verified once at the end of M1, after BW-01-06 adds the link checker. Plus the Definition of Done.
- **Out of scope:** Any package code
- **Estimate:** XS

### BW-01-02 · Biome lint and format

- **Goal:** One formatter and linter for the repo.
- **Files touched:** `biome.json`
- **Depends on:** BW-01-01
- **Acceptance:** `pnpm lint` exits 0; a file with `any` fails. Plus the Definition of Done.
- **Out of scope:** ESLint, Prettier
- **Estimate:** XS

### BW-01-03 · apps/web placeholder app

- **Goal:** Vite React TS app rendering one line, with a Vitest test.
- **Files touched:** `apps/web/**` except `apps/web/playwright.config.ts` and `apps/web/e2e/**` (those are BW-01-04); see BRIEF-01
- **Depends on:** BW-01-01
- **Acceptance:** `pnpm dev` shows "Burn Workstation"; `pnpm test` passes. Plus the Definition of Done.
- **Out of scope:** Any layout or styling
- **Estimate:** S

### BW-01-04 · Playwright smoke test

- **Goal:** Browser test that fails on console errors.
- **Files touched:** `apps/web/playwright.config.ts`, `apps/web/e2e/smoke.spec.ts`
- **Depends on:** BW-01-03
- **Acceptance:** `pnpm e2e` passes; injecting a `console.error` makes it fail. Plus the Definition of Done.
- **Out of scope:** Screenshot tests (M2)
- **Estimate:** XS

### BW-01-05 · CI workflow and gitleaks

- **Goal:** Lint, typecheck, test, build, e2e and secret scan on every PR.
- **Files touched:** `.github/workflows/ci.yml`, `.github/pull_request_template.md`, `.github/ISSUE_TEMPLATE/{component,concern,bug}.md`
- **Depends on:** BW-01-02, BW-01-04
- **Acceptance:** Actions pinned to verified SHAs; `permissions: contents: read`; issue templates match BRIEF-01. Both jobs green on the PR is recorded as 'pending Storm's push' in M1 (see the M1 DoD in 11-task-catalog). Plus the Definition of Done.
- **Out of scope:** Deploys, releases
- **Estimate:** S

### BW-01-06 · Handbook and repo docs

- **Goal:** Copy this handbook in, plus AGENTS.md, CONTRIBUTING, LICENSE (Apache-2.0), NOTICE, and the link checker.
- **Files touched:** `docs/**`, `AGENTS.md`, `CONTRIBUTING.md`, `LICENSE`, `NOTICE.md`, `README.md`, `tools/link-check/check.mjs`
- **Depends on:** none
- **Acceptance:** `diff -r <plan>/docs docs` shows only `archive/` missing and `docs/intake/` added; AGENTS.md and CONTRIBUTING.md byte-identical to 12 and 13; `pnpm docs:links` passes and a broken link in `docs/README.md` fails (then revert). Plus the Definition of Done.
- **Out of scope:** Editing the handbook's content
- **Estimate:** XS
