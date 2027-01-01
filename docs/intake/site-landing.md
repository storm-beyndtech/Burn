# Intake: the landing

- **Ticket:** BW-21-01 (The site)
- **Source:** the edited landing, revision R42, as kept outside this repo. It is edits laid over the built page of Burn's release branch (`services/site`, on `gh-pages`).
- **Purpose:** `burn.rugburn.io` becomes source that can be tested (ADR-037).
- **Provenance and licence:** the edits, the marks, the wordmark and the funding drawing are Burn's own work, Apache-2.0 here. The page under them came from OpenCode (MIT). None of its code, styles or text is here.
- **What comes in:** the measures of the frame, the marked link with its stripes, the reticle, the hatched wordmark, the funding drawing, the case clock, the look of the link under the title, the greys, the title and its sentence "Watch it burn." and the three outside links.
- **Approval:** Storm designed the landing with us, and asked for the stripes and the one title face on 2026-12-31, and for the drawing without a label, the Binance clock and the first link's old look on 2027-01-01.

## Changes made

| Source | Here | Why |
|---|---|---|
| Edits applied to a finished page as it is served | Pages written by `apps/site/scripts/build.ts` | So it can be read, tested and reviewed |
| Colours written in the page | The same greys and ember, as variables of the site | Storm, 2026-12-31: the page keeps its look |
| A variable font file from the page | The same file, beside its licence (OFL 1.1) | The titles were drawn between two weights the workstation's files have |
| Mono type for the titles of the inner pages | The face of the front page's title | Storm, 2026-12-31: one consistent face |
| A field guide | The docs | The guide described a tool that no longer exists |
| "Open the KYLIE case" as the first link | "Join the waitlist", with the same type and the same square arrow | Storm, 2027-01-01 |
| IBM Plex Mono for that link, from a font service | The regular file of `@ibm/plex` 6.4.1, unchanged, beside its licence (OFL 1.1) | No outside requests |
| The funding drawing with the name and the figures of its case | The drawing alone | Storm, 2027-01-01 |
| The clock of the KYLIE case | The clock of the Binance case, from its public draft | Storm, 2027-01-01: it may be public, and it is the main case |
| A clock drawn as one picture, counting up | The same clock as text and lines, with the recorded times in the page | On a phone the text of a picture shrinks |
| A dark line between the marked link and its stripes | The solid part and the stripes are one gradient, all at full strength | Storm, 2027-01-01: a join between two layers could show as a line on a scaled screen |
| The floating Workstation button | Left out | There is no public workstation to open yet |
| Icons of X, Discord and GitHub | The same three, as shapes in the page | They are the marks of those companies and point only to our pages there |

The drawing holds no address and names no case. The clock holds three recorded times and no address.
