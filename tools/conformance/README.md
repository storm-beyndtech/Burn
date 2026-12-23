# conformance

BW-04-18 (ADR-031). Runs the case-model extractors and the knowledge-graph index over a case folder and reports what they read and what they missed, so the graph is checked against real vaults and not only against the synthetic cases.

```sh
pnpm conformance ../Rugburn-Cases/KYLIE-2026-001
```

The folder is read where it is. Nothing is copied or written, and the report goes to the terminal.

## What it reports

- **Files** by extension, and the tool folders it skips (`.obsidian`, `.git`, `.trash`).
- **Notes:** wikilinks in the body, wikilinks inside code (Obsidian shows those as text), claim callouts and how many were read, wikilinks in frontmatter by field, and notes by `type` with how many were read into a record.
- **Frontmatter:** every field name and its count; for `type`, `tier`, `evidence_state`, `status` and `confidence`, their values.
- **Tables:** each CSV header, whether the graph reads it, its rows and the edges it gave.
- **JSON:** the shapes of the JSON files and their top-level field names. How many the graph read something from: launch lists and saved transactions.
- **Graph:** nodes by kind, and edges by kind with how many are unresolved.
- **Problems:** what the extractors reported, by kind.

## Counts and field names only

The report never prints an address, signature, id, label, amount, date or line of text from the case, so it can go into a pull request. A field name or value that could carry case data is printed as `(other name)` or `(other value)`:

- Values are shown only as lowercase words with no digits (`observed`, `cross-verified`, `high`).
- Frontmatter and JSON field names are shown only in snake_case or camelCase, with no digits and never two capitals in a row. A key like `Hub H`, `OBS-001` or a piece of an address is hidden.
- Problems keep their lowercase words; anything else becomes `…`.

These rules are a filter, not a proof. Read the report before you paste it anywhere. `conformance.test.mjs` checks them against both generated cases: no value from either case may appear in its report.

## How it runs

`cli.mjs` registers `resolve-ts.mjs`, a Node resolve hook that adds the `.ts` extension the case-model source leaves out, then imports the source directly. Node strips the types itself. The test runs in `pnpm check`.
