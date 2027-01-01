import { safe } from "./html.ts";
import { links } from "./links.ts";

/** The public cases, newest first. Each opens its full replay, at an address people can share. */
export const cases = [
  { slug: "binance", title: "Binance on Solana", when: "October 2026", replay: links.binance },
  { slug: "kylie", title: "KYLIE", when: "August 2026", replay: links.kylie },
] as const;

/** Each graph is the main cluster of its case, as the workstation lays it out, in the page's colours. */
export const caseList = (graphs: readonly string[]) => `<h1>Cases</h1>
<ul class="cases">${cases
  .map(
    ({ title, when, replay }, i) =>
      `<li><a href="${replay}">${graphs[i]}<h2>${safe(title)}</h2><p>${when}</p></a></li>`,
  )
  .join("")}</ul>`;
