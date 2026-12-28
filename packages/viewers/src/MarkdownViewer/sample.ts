import type { CaseLinks } from "../links";

/** A made-up note with one of everything, for the stories and the tests. */
export const note = `---
id: INT-017
type: wallet
address: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin"
status: verified
tags: [relay, "first ring"]
funded_by: "[[WAL-001|the hub]]"
report: https://example.org/report
opened: 2026-06-01
wallets:
  - "[[WAL-001]]"
  - "[[INT-226]]"
---

# INT-017, a relay

It took **5 SOL** from [[WAL-001|the hub]] and sent it on in *seventy seconds*.
The plan was ~~one~~ two steps, and \`OBS-014\` is the first. See [[WAL-404]] too.

## What it did

- Funded at 00:03, see [the report](https://example.org/report "The report")
- Split the money
  1. half to INT-226
  2. half to INT-172, in a sentence long enough that it has to go on to a second line of the page to be read
- [x] Check the fee payer
- [ ] Find who paid \\*before\\* June

| When  | To            |   SOL | Why                         |
| ----- | ------------- | ----: | --------------------------- |
| 00:04 | [[INT-226]]   |  2.50 | first **half**              |
| 00:04 | [[A\\|a name]] | 12.00 |                             |
| 00:09 | [notes](b.md) |  0.01 | fees &amp; rent<br>returned |

`;

/** The rest of what a note can hold, on a page of its own so a picture shows all of it. */
export const claims = `### How sure

> [!claim derived 0.8] The hub paid for both relays, see [[OBS-014]].
> Nothing else funded them. ^c-1

> [!claim hypothesis 0.4] One person runs all three.

> [!warning] Two addresses here look alike.

> They always move within a minute of each other.

\`\`\`json
{ "slot": 483134776, "err": null, "ok": true, "by": "hub" }
\`\`\`

---

Back to [the start](#how-sure). [brackets] stay as they are. <!-- a comment shows -->
`;

const known = new Set(["WAL-001", "INT-226", "OBS-014"]);
const find = (name: string) =>
  known.has(name) ? { type: "node", id: `made-up:${name}`, title: name } : null;
/** Three names the made-up case has. Any other has nothing behind it. */
export const links: CaseLinks = { linked: find, named: find };
