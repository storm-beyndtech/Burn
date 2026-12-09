# ticket-scope

BW-02-12. Checks that every commit on a branch stays inside its own ticket (12-agent-rules, "One PR per milestone, one ticket per commit").

```sh
pnpm scope                      # tests, then every commit since origin/main
node tools/ticket-scope/scope.mjs --base origin/main
```

For each commit since the merge base:

- A commit that touches only the handbook (`docs/`, `AGENTS.md`, `CONTRIBUTING.md`) passes.
- Otherwise its subject must name exactly one ticket ID (`BW-MM-nn` or `BW-MM-Cnn`), and every file it touches must match that ticket's **Files touched** in `docs/tickets/`, read at `HEAD`, so fixing a ticket's list first is enough.
- Always allowed: `docs/intake/*.md`, `docs/adr/*.md`, `apps/workshop/__vis__/**`, `__snapshots__/` and `*-snapshots/` folders, and `pnpm-lock.yaml` when the ticket lists a `package.json`.

A failure names the commit, the ticket and the file. CI runs it on every pull request against the PR's base branch.
