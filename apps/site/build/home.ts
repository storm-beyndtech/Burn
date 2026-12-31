import { type Case, clock } from "./case.ts";
import { safe } from "./html.ts";
import { pause } from "./icons.ts";
import { at } from "./links.ts";

/** `map` is the drawing of the case the front page shows. It takes the page's colours. */
export const home = (shown: Case, map: string) => `
<section class="hero">
<h1>Watch it burn.</h1>
<p>Burn makes on-chain investigations reproducible, giving the public a way to verify findings against the original records.</p>
<p class="go"><a class="join" href="${at("/waitlist/")}">Join the waitlist</a>${shown.open ? `<a class="open" href="${safe(shown.open.to)}">${safe(shown.open.label)} <span aria-hidden="true">→</span></a>` : ""}</p>
</section>
<figure class="map"><label class="pause" title="Pause the replay"><input type="checkbox" aria-label="Pause the replay">${pause}</label>${map}<figcaption>${safe(shown.map)}</figcaption></figure>
${clock(shown.clock)}
`;
