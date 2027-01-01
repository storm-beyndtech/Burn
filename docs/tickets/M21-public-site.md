# M21 · Public site

The front page, the docs, the build log and the waitlist as static source in `apps/site` (ADR-037), served at burn.rugburn.io.

Order: build the concern tickets marked as setup first (tokens, configs, registries), then the component tickets, then the wiring tickets. Each ticket's "Depends on" line is the truth; follow it.

Always allowed on top of each ticket's Files touched: `docs/intake/*.md` intake notes (see 12-agent-rules), and `pnpm-lock.yaml` when the ticket changes dependencies.

Estimates: **XS** ≤ 1 hour, **S** ≤ half a day, **M** ≤ 1 day, **L** ≤ 2 days. Nothing bigger than L is allowed; split it.

## Concern tickets

BW-21-01 to BW-21-04 come from Storm on 2026-12-31: the landing was far behind the workstation, and people asked to try Burn needed docs and a waitlist.

### BW-21-01 · The site

- **Goal:** The front page and its frame as static source: the rail with its marked link, both themes, the drawing and the clock of one public case, and a build that stops at a link to nowhere.
- **Files touched:** `apps/site/{package.json,tsconfig.json,vite.config.ts}`, `apps/site/{assets,build,scripts,src}/**`, `apps/site/test/{clock,markdown}.test.ts`, `packages/config/depcruise.cjs`, `NOTICE.md`
- **Depends on:** ADR-037, BW-08-07
- **Acceptance:** `pnpm --filter @burn/site build` writes a static folder with no server code; nothing scrolls sideways at 390px; a reader who asked for less movement sees none; with the content policy on, no page logs an error; `pnpm check` covers the package. Plus the Definition of Done.
- **Out of scope:** The docs, the form and the deploy
- **Estimate:** L

### BW-21-02 · The docs and the build log

- **Goal:** Someone who has never seen Burn can install it, open a case, read a wallet, check a case and put an agent on it from the docs alone. The build log says what changed and links the pull requests.
- **Files touched:** `apps/site/content/**`
- **Depends on:** BW-21-01
- **Acceptance:** Every command and key in the docs is one the code has; what does not work yet is said on the status page; every link lands on a page, a heading or a file that exists; nothing in them comes from a real case. Plus the Definition of Done.
- **Out of scope:** Search; more than one language
- **Estimate:** L

### BW-21-03 · The waitlist form

- **Goal:** The form sends an email address, a role and a use to Rugburn, says plainly what happened, and keeps what was typed when it fails.
- **Files touched:** `apps/site/test/waitlist.test.ts`, `apps/site/src/{main,waitlist}.ts`, `apps/site/build/{home,waitlist}.ts`
- **Depends on:** BW-21-01
- **Acceptance:** Nothing is sent before the button is pressed; only a saved row is shown as a yes; a taken address, too many tries, a wrong field and no answer each have their own words; the keyboard goes to the first field that is wrong. Plus the Definition of Done.
- **Out of scope:** The database and the endpoint, which are in the repo of Rugburn
- **Estimate:** M

### BW-21-04 · The README after the wallet screen

- **Goal:** Since BW-08-11 the desktop app writes a case and since BW-08-13 it keeps the RPC URL. The README still says it does neither.
- **Files touched:** `README.md`
- **Depends on:** BW-08-13
- **Acceptance:** The README says when the app writes and where the URL is kept, and lists reading a wallet as working. Plus the Definition of Done.
- **Out of scope:** The pictures
- **Estimate:** XS

BW-21-05 comes from Storm on 2027-01-01: the docs were hard to read, and the links of the front page stood above their list.

### BW-21-05 · The docs have a layout of their own

- **Goal:** The docs are laid out for reading: a bar, a list of the docs only, the page and what is on it, with highlighted code and parts made for steps, warnings, tabs, folders and keys.
- **Files touched:** `apps/site/{build,scripts,src}/**`, `apps/site/content/docs/**`, `apps/site/test/markdown.test.ts`
- **Depends on:** BW-21-02
- **Acceptance:** The links of the front page are not in the docs; every block of code keeps every character it had; a language, a callout or a block the build does not know stops it; tabs work with the keyboard and without a script; both themes, and nothing scrolls sideways at 320px. Plus the Definition of Done.
- **Out of scope:** Search; the build log
- **Estimate:** M

BW-21-06 comes from Storm on 2027-01-01: people should be able to replay the Binance and KYLIE cases, and share them.

### BW-21-06 · A list of public cases

- **Goal:** The site lists the public cases by their graphs, and each opens its full replay.
- **Files touched:** `apps/site/{build,scripts,src,assets}/**`
- **Depends on:** BW-21-01
- **Acceptance:** Each case shows the main cluster of its graph in the colours of the page, with only the hub in ember, its name and when it happened, and nothing more; opening one opens its full replay at an address of its own; the rail has no link to Rugburn, whose mark stands with the social icons in their colour; nothing scrolls sideways at 320px. Plus the Definition of Done.
- **Out of scope:** Case data and map code in the site, and cases Storm has not approved
- **Estimate:** S
