# apps/workshop

The component workshop: Storybook 10 with stories as Vitest browser tests ([ADR-008](../../docs/adr/ADR-008-storybook-workshop.md)).

| Command (repo root)                            | What it does                                                                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm workshop`                                | Storybook on http://localhost:6006                                                                                               |
| `pnpm test:stories`                            | Every story as a Chromium test: play function, a11y check (violations fail), screenshot comparison for stories tagged `snapshot` |
| `pnpm --filter @burn/workshop baselines:linux` | Regenerates the linux baselines in Docker                                                                                        |

Stories are read from `apps/workshop/src/**/*.stories.tsx` and `packages/*/src/**/*.stories.tsx`. Theme and viewport are toolbar globals.

## Screenshot baselines

Each story tagged `snapshot` that passes its play function and a11y check is captured (the story root, not the whole page) and compared with `__vis__/<platform>/<story directory from the repo root>/<file>/<story>.png`. A diff over 0.1% of the story's pixels fails.

- CI runs on Linux and compares against `__vis__/linux/`, which is committed. A story without a linux baseline fails in CI.
- `pnpm --filter @burn/workshop baselines:linux` renders the linux baselines in the Playwright image for the pinned Playwright version (Ubuntu 24.04, like CI) and copies them into `__vis__/linux/`. Review every changed image before committing it. Baselines of deleted stories are not removed; delete those by hand.
- Baselines for other platforms (`win32`, `darwin`) are written on the first local run and are not committed. A first run fails once with "No existing reference screenshot found; a new one was created"; run again.
- Diffs and actual screenshots of a failing run are written to `.vitest/` (ignored).
