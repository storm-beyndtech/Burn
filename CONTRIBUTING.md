# 13 · Contributing (CONTRIBUTING.md)

## Setup

```bash
# Node 22 LTS and pnpm 9 (corepack enable)
pnpm i
pnpm dev          # the workstation on http://localhost:5173
pnpm workshop     # Storybook on http://localhost:6006
pnpm fixtures:gen # generate fixtures (seeded)
```

## Commands

| Command | Does |
|---|---|
| `pnpm check` | lint + boundaries + stylelint + typecheck + unit tests |
| `pnpm e2e` | Playwright end-to-end and screenshot tests |
| `pnpm test:stories` | Storybook stories as tests (a11y, interactions, visual snapshots) |
| `pnpm vis:update` | Re-baseline visual snapshots. Only in the PR that intends the change, and say so in the PR |
| `pnpm new:component <layer> <Name>` | Scaffold the six component files |
| `pnpm perf` | Run the perf harness locally |
| `pnpm lint:boundaries` | Just the import-boundary check |

## Tooling and why

| Tool | Licence | Job |
|---|---|---|
| Biome | MIT | Lint and format TS/JSON in one fast tool |
| stylelint + stylelint-declaration-strict-value | MIT | Tokens-only CSS |
| dependency-cruiser | MIT | The layer ladder and library fences |
| Vitest | MIT | Unit tests |
| Testing Library | MIT | Component tests by role |
| Storybook 10 + addon-vitest + addon-a11y | MIT | Component workshop, stories as tests, a11y |
| `@vitest/browser` + `@vitest/browser-playwright` | MIT | Stories in Chromium and Vitest's built-in `toMatchScreenshot`: local visual snapshots, no paid service |
| Playwright | Apache-2.0 | End-to-end tests, frame screenshots, perf |
| Husky + lint-staged | MIT | Pre-commit checks on staged files |
| Gitleaks CLI (pinned, checksum-verified binary; not the gitleaks-action, which has a commercial EULA) | MIT | Secret scanning in CI |

### The component workshop

Storybook lives in `apps/workshop` and picks up every `*.stories.tsx` under `packages/`.

- **Globals:** theme (the three built-ins) and viewport (1440, 390).
- **Visual regression:** Vitest's built-in `toMatchScreenshot` snapshots every story tagged `snapshot`. CI runs `pnpm test:stories` in Chromium on Linux and compares against the committed baselines in `apps/workshop/__vis__/linux/`. A diff over 0.1% of pixels fails. `pnpm --filter @burn/workshop baselines:linux` renders new baselines in Docker, on the same OS as CI.
- **Chromatic** (paid, hosted) is an option later if we want review UI for diffs. It isn't needed.
- **Why not Ladle:** Ladle is lighter and faster, but Storybook 10 runs stories as Vitest browser tests, has a solid a11y addon and compares screenshots through Vitest with no service. Those three are the reason we picked it ([ADR-008](adr/ADR-008-storybook-workshop.md)).

## PR flow

1. Work on the milestone branch, `m<NN>-slug`, from the latest `origin/main` (11-task-catalog).
2. Commit each ticket's work under its own ID: `feat(ui): BW-06-C01 badge atom`, `fix(shell): BW-07-09 focus existing tab`. One commit never mixes two tickets.
3. When the milestone is done, open one PR with the template. CI then runs lint, boundaries, typecheck, unit tests, stories, e2e, the ticket-scope check on every commit, gitleaks, build and (once Storm has set it up) the Vercel preview.
4. Storm reviews and squash-merges. Nobody else merges.

## Secret scanners and chain data

Two scanners read every PR: Gitleaks, in our own CI, and GitGuardian, a GitHub app. Solana signatures and addresses are long random-looking strings, so GitGuardian can call recorded chain responses "Generic High Entropy Secret". They're public chain data.

- **Where recordings go:** `crates/*/tests/recordings/` and `crates/burn-core/tests/case-folder/receipts/`, nowhere else. Those are the only paths the maintainers exclude in GitGuardian, for this repo only. Gitleaks still scans them.
- **Never record** an endpoint URL, a request header or a key: a recording holds the JSON-RPC request and response bodies only.
- **If GitGuardian flags your PR,** open the file and line it names. Chain data in one of those folders: say so in the PR, and a maintainer closes the alert. Anything else, treat as a real leak: revoke the key first, then tell a maintainer.

## Review checklist (for reviewers)

- Follow one interaction with the keyboard only.
- Toggle a light and a dark theme.
- Check 390px.
- Turn on reduced motion.
- Open the worst-case fixture.
- For anything citing evidence: follow it back to its source. Missing receipts must show as gaps.

## Good first tickets

Themes, viewers and individual atoms are self-contained. Look for tickets marked XS or S whose dependencies are merged, labelled `good first issue`.
