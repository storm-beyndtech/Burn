# 12 · Agent rules (AGENTS.md)

These rules apply to every coding agent (Codex, DeepSeek, anything else) and every human. The repo's `AGENTS.md` is a copy of this file.

## Before you start

1. Read the ticket. Then read only the docs it links to. You don't need the whole handbook.
2. Check that every "Depends on" item is merged. The remote is `origin` (https://github.com/storm-beyndtech/Burn), and "merged" means merged into `origin/main` through a pull request that Storm squash-merges. If one isn't, stop. **Inside a milestone:** a ticket may start once its prerequisite tickets from the same milestone are committed and verified (their acceptance checks run and pass) on that milestone branch. Prerequisites from earlier milestones must be on `origin/main`. Start each milestone branch from the latest `origin/main` (run `git fetch origin` first).
3. Read the inventory row in 05-components for every component you touch. The inventory wins on props and states.
4. **Replay first (ADR-027).** If the ticket or the inventory row names a replay source, open it before writing anything. You port and harden it; you don't design a new one. Where the replay and a generic default disagree, the replay wins unless an ADR says otherwise. If the ticket asks for something generic where the replay has a reference, the ticket is wrong: stop and say so.
5. **Intake notes first.** Before you copy any file into the repo from somewhere else (this handbook, the fork's Burn files, rugburn-client; outside code is never copied, see Safety 4), write its intake note in `docs/intake/<name>.md` from `docs/templates/intake.md`, with sources, provenance and licence (ADR-024), destination and permitted changes. Copy only after the note is approved.

## While you work

1. **One PR per milestone (more only when Storm asks for an early merge), one ticket per commit.** A PR never mixes two milestones. Every commit's subject names exactly one ticket ID, and the commit touches only that ticket's Files touched, plus the standing exceptions: `docs/intake/*.md`, ADRs in `docs/adr/`, generated snapshots, and `pnpm-lock.yaml` in a ticket that lists a `package.json`. A commit that only syncs the handbook touches only `docs/`, `AGENTS.md` and `CONTRIBUTING.md`. The ticket-scope check (BW-02-12) enforces this on every commit.
2. **Values come from tokens.** No raw colour, size, spacing, radius, shadow, duration or z-index. If you need one, the ticket is wrong, so stop and say so.
3. **Components come from the inventory.** Don't create a component, prop, variant or state that isn't in 05-components.
4. **Icons go through `<Icon name>` and `<FileIcon path>`.** Never import an icon library directly.
5. **No new dependencies** without an ADR in the same PR (and the library must be MIT, ISC, Apache-2.0, BSD, Unicode-3.0 (ADR-041), Zlib (ADR-055) or the Unlicense (ADR-043); ADR-055 also names five MPL-2.0 crates, for the desktop app only). The BRIEF-01 set is the one exception: ADR-001, ADR-002 and ADR-023 already cover it.
   - **Versions:** the latest stable release compatible with the fixed majors (React 19, Node 22, pnpm 9), pinned exactly in `package.json` and the lockfile. No major upgrades and no pre-releases without an ADR.
6. **Views, not drawers.** Anything that needs space is a view in the dockview layout tree. Never build a drawer, sheet, slide-over or fixed side panel. Never assume where a view lives. It must work in any group, floating, maximised and popped out. See the fence in 08-guardrails.
7. **Relationships come from the knowledge graph.** Never build a second index or compute links inside a view. Use the query API or a projection.
8. **Keep tiers apart.** Observed, derived and hypothesis are never mixed in one list, and no claim is shown without its receipts or a visible gap. Layout is not evidence: where a node sits, and what it sits near, never implies ownership, coordination or confidence (09-visualization).
9. **Respect the ladder.** Imports go down it only (03-folder-structure). Don't silence the boundary lint.
10. **Use real-shape fixtures.** Never invent tidy sample data.
11. **No cleanups outside the ticket.** Don't refactor, reformat, rename or "improve" anything the ticket doesn't name.
12. **Write tests and stories first** for components. Stories per state come first, then the code until they look right.

## Safety

1. Never commit secrets, `.env` files, API keys or private case data. `fixtures/` holds synthetic data only.
2. Never push to `main`, force-push, merge, deploy, publish a release, create repos or change repo settings. Storm does those. You may push your own milestone branch to `origin` and open a pull request into `main` (`gh pr create`) only when Storm explicitly authorises it in the session. A milestone ends when that pull request is open with its checks green; Storm reviews and squash-merges it. Never a merge commit, rebase of pushed history, or local fast-forward of `main`; after Storm merges, update local `main` with `git pull --ff-only`.
3. Commit author: `Victor Nwachukwu <84206541+storm-beyndtech@users.noreply.github.com>`. No AI labels, no `Co-authored-by`, no "generated by" text in code, docs or commit messages.
4. **Outside code is studied, not copied (ADR-030).** Read code that isn't Storm's to learn how it solves a problem, then write Burn's own version in Burn's conventions. Never paste, vendor, port or translate it, whatever its licence; that includes the upstream OpenCode files in the fork and snippets from docs or answers online. What may come in: Storm's own code (rugburn-client, the replay study, the fork's Burn files) through an intake note; libraries as dependencies (rule 5 under "While you work"); and licensed assets used unchanged, such as fonts, with their licence file and a NOTICE.md entry. For GPL, AGPL, EPL and CC BY-SA projects (Zed, Logseq, SiYuan, Theia, vscode-icons artwork), learn from the product's behaviour and documentation, not its source. When outside code shaped a change, name it in the PR and say what Burn does differently.
5. **Licence and provenance:** the repo is Apache-2.0 (ADR-024). From the fork, only Burn files under `LICENSE-BURN` come in, and they stay Apache-2.0 (never relabel them MIT); upstream OpenCode files are MIT and are studied, not copied (ADR-030). rugburn-client is Storm's own code and becomes Apache-2.0 as it enters. Record which applies in the intake note; if it's unclear, stop and ask.

## When you finish

1. Run `pnpm check` and `pnpm e2e`.
2. Go through the Definition of Done in 11-task-catalog item by item, and tick it in the PR template. M1 uses the staged M1 DoD in the same file.
3. In the PR, say what you checked and how, with screenshots for UI.
4. If you found something wrong in the handbook, list it under "Handbook issues". Don't fix it in this PR.
