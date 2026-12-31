import { elapsed, moment } from "../src/clock.ts";
import { safe } from "./html.ts";

interface Moment {
  label: string;
  /** UTC, as the case records it. */
  at: string;
}

/** The public case the front page shows. Its words and times are data, so another case can take its place. */
export interface Case {
  map: string;
  /** Where the case can be opened, when it can. */
  open?: { label: string; to: string };
  clock: { title: string; from: Moment; mark: Moment; to: Moment; caption: string };
}

/** The time between two moments of the case. It counts up when the reader gets to it (`src/clock.ts`). */
export function clock({ title, from, mark, to, caption }: Case["clock"]): string {
  const [start, between, end] = [from.at, mark.at, to.at].map((each) => Date.parse(each)) as [
    number,
    number,
    number,
  ];
  if (!(start <= between && between <= end)) throw new Error(`${title}: moments out of order`);
  const dated = from.at.slice(0, 10) !== to.at.slice(0, 10);
  const at = (100 * (between - start)) / (end - start);
  const time = (value: number, iso: string) =>
    `<time datetime="${iso}">${moment(value, dated)}</time>`;
  return `<section class="case"><h2>${safe(title)}</h2><figure class="clock" data-clock data-from="${start}" data-to="${end}"${dated ? " data-dated" : ""}>
<p class="ends"><span>${safe(from.label)}</span><span>${safe(to.label)}</span></p>
<p class="mark" style="--at:${at.toFixed(2)}%"><span>${safe(mark.label)}</span></p>
<div class="span"></div>
<p class="ends times">${time(start, from.at)}<b data-elapsed>${elapsed(end - start)}</b>${time(end, to.at)}</p>
<figcaption>${safe(caption)}</figcaption>
</figure></section>`;
}
