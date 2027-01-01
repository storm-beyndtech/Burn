import { type Case, clock } from "./case.ts";
import { pause } from "./icons.ts";
import { at } from "./links.ts";

/** The link with the ember square, as the landing has always had it. */
export const go = (label: string) => `${label} <span class="arrow" aria-hidden="true">→</span>`;

/** `map` is the drawing under the hero. It takes the page's colours and names no case. */
export const home = (shown: Case, map: string) => `
<section class="hero">
<h1>Watch it burn.</h1>
<p>Burn makes on-chain investigations reproducible, giving the public a way to verify findings against the original records.</p>
<a class="go" href="${at("/waitlist/")}">${go("Join the waitlist")}</a>
</section>
<figure class="map"><label class="pause" title="Pause the animation"><input type="checkbox" aria-label="Pause the animation">${pause}</label>${map}</figure>
${clock(shown)}
`;
