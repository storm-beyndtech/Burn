# ADR-030: Outside code is studied, not copied

- **Status:** accepted
- **Date:** 2026-12-13
- **Deciders:** Storm (Victor Nwachukwu)

## Context
ADR-024 and the agent rules allowed third-party code into the repo as long as it kept its licence header and was credited in NOTICE.md, and they planned for upstream OpenCode files to come in from the fork under MIT. Storm wants something stricter. Burn learns from other projects, but what it ships is written in Burn's own conventions (tokens, the inventory, the ladder, the evidence tiers), so pasted code would be foreign to the codebase even when its licence allows it. As of this decision, no outside code has been copied in. The only third-party material in the repo is three fonts, used unchanged.

## Decision
- **Outside code is studied, never copied.** Code that isn't Storm's may be read to learn how it solves a problem. The Burn version is then written fresh, in Burn's conventions. No pasting, vendoring, porting or line-by-line translation, whatever the licence. This includes the upstream OpenCode files in the fork and small snippets from documentation or answers online.
- **What may come into the repo:**
  - **Storm's own code:** rugburn-client, the replay study and the fork's Burn files under `LICENSE-BURN`. Each comes in through an intake note, as ADR-024 says.
  - **Libraries as dependencies**, declared in `package.json` with an ADR (agent rule 5) and used as libraries, not copied out of `node_modules`.
  - **Licensed assets used unchanged**, such as fonts, with their licence file and a NOTICE.md entry.
- **Copyleft projects stay off limits as sources.** For GPL, AGPL, EPL and CC BY-SA projects (Zed, Logseq, SiYuan, Theia, vscode-icons artwork), learn from the product's behaviour and documentation, not from its source.
- **Say what was studied.** When outside code shaped a change, the PR description names it (project, file, commit) and says what Burn does differently. Nothing from it goes in the repo.
- This amends ADR-024: the bullet on upstream OpenCode files no longer allows copying them.

## Alternatives considered
- Keep ADR-024 (copy permissive code with its header): legal, but it brings in other projects' conventions and makes provenance harder to defend.
- Ban reading outside code altogether: throws away what other projects have learned, and isn't enforceable.

## Consequences
- **Easier:** everything in the repo is either Storm's, a declared dependency, or an unchanged asset, so provenance stays simple to defend. NOTICE.md stays short.
- **Harder:** a problem that another project solved well has to be solved again. Expect that cost and budget for it in tickets that port behaviour from OpenCode.
- **To watch:** "studied" must not drift into "copied with renamed variables". Review the PRs that name a studied source most closely.
