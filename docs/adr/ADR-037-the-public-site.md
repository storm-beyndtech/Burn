# ADR-037: The public site

- **Status:** accepted 2027-01-01 by Storm. On 2026-12-18 they chose Cloudflare, the two domains and public access, and on 2026-12-31 they asked for the docs and a waitlist kept by Rugburn.
- **Date:** 2026-12-31
- **Deciders:** Storm (Victor Nwachukwu)

## Context
`burn.rugburn.io` serves an old built page with edits laid over it. It can't be tested or reviewed as source, its text is far behind the workstation, and its page source still names the project it was forked from. People who are asked to try Burn have nowhere to read how it works, and no way to say that they want to.

## Decision
1. **The site is source, in `apps/site`.** It is static: pages written at build time by a small script, with one style sheet and one small script. No framework, no server code.
2. **It keeps the look and the addresses of the page it replaces.** The frame, the marked link in the rail, the case drawing, the case clock, the wordmark, the greys and the type come from the edited landing. Every page stays under `/burn-by-rugburn/`, because links to it are already out there. The old shell's code isn't ported (ADR-030); `docs/intake/site-landing.md` says what is.
3. **One face for every title.** Plus Jakarta Sans, the face of "Watch it burn.", for titles and text. Geist Mono is for code, and IBM Plex Mono for the one link that asks people to join, as on the page this replaces.
4. **The docs are part of the site, at `/docs/`.** They are Markdown in `apps/site/content/docs`, so a change to Burn and to its docs is one pull request. A second site would need its own look, host and search for no gain at this size. They have a frame of their own: a bar, a list of the docs only, the page, and what is on it. The links of the front page aren't in it.
5. **The build refuses what would mislead a reader.** A link to a page, a heading or a file of the repo that isn't there stops it. So does Markdown it can't draw, and a page that no list names.
6. **Markdown is read by `@lezer/markdown`,** the parser the workstation already uses for notes (ADR-004, ADR-048). No new package. HTML in a page is shown as text.
7. **The waitlist is Rugburn's.** The form posts to `www.rugburn.io/api/burn-waitlist`, and Rugburn keeps the answers in its own database, beside its other accounts and under its privacy policy. An earlier draft kept them in Cloudflare D1: a second place for personal data, with its own deletion and export to build. Only a saved row is shown as a yes.
8. **Nothing else leaves the page.** No analytics, no cookies, no outside fonts or scripts. The content policy allows a connection to the waitlist and to nothing else. The choice of theme stays in the browser.
9. **The front page shows one public case,** as a drawing in the page's own colours and a clock, never as a picture of the workstation: it stays sharp, and it follows the theme. The clock is that of the Binance case on Solana, which Storm approved for it on 2027-01-01. The drawing has no caption and names no case. Both are files in `assets/case`. Another case goes there only when Storm has approved its exact files.
10. **It says only what is on `main`.** What doesn't work yet is on the status page, in the same words as the README.
11. **Cloudflare serves it,** at `burn.rugburn.io`, as static files. Storm owns the account and says when to deploy. This replaces the Vercel lines in 14-release for the site only.
12. **Public cases are listed at `/cases/`** (added 2027-01-01, asked for by Storm). The list shows the main cluster of each case's graph, its name and when it happened. Opening one opens its full replay on Rugburn, at an address people can share. The site holds a drawing of each cluster, without names or addresses, and no case data or map code. A case goes in only when Storm has approved it for the public. Binance on Solana and KYLIE are the first two.

## Alternatives considered
- **Keep laying edits over the old build:** quick at first, but nothing in it can be tested, and each edit makes the next one harder.
- **A docs service or a docs framework:** search and versions for free, but a second look, a second host and hundreds of packages for thirty pages of text.
- **React, as in the workstation:** the pages have one form and three buttons.
- **A form run by another company:** faster, and it would hand visitors' details to a third party.

## Consequences
- Whoever changes what Burn does also changes its page, or the docs drift. The status page is the first to check.
- There is no search in the docs yet. The list at the left is short enough to read; when it isn't, search is a ticket.
- The form can't work until Rugburn's side is live. The site goes out after it.
- The browser workstation at `workstation.rugburn.io`, and builds for early testers, stay in the drafts until Storm takes them up.
