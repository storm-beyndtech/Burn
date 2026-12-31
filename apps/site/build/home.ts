import { at, links } from "./links.ts";
import { waitlist } from "./waitlist.ts";

const arrow = '<span class="arrow" aria-hidden="true">→</span>';

/** A clip has a still beside it, for a reader who asked for less movement. */
const picture = (image: string, alt: string, load: string) => {
  const still = image.endsWith(".webp")
    ? `<source media="(prefers-reduced-motion: reduce)" srcset="${at(`/${image.replace(".webp", "-still.webp")}`)}">`
    : "";
  return `<picture>${still}<img src="${at(`/${image}`)}" alt="${alt}" width="1600" height="909" ${load}></picture>`;
};

const shown = (title: string, text: string, image: string, alt: string, more: string) =>
  `<section class="shown"><div><h2>${title}</h2><p>${text}</p><a class="more" href="${at(more)}">How it works</a></div>${picture(image, alt, 'loading="lazy" decoding="async"')}</section>`;

/** `funding` is the drawing of the public KYLIE case, which has no address in it. */
export const home = (funding: string) => `
<section class="hero">
<h1>Watch it burn.</h1>
<p>Burn is the open-source, verifiable forensics workstation and agent harness for Solana. Follow the money, keep the proof, and let anyone check it.</p>
<p class="go"><a href="${at("/#waitlist")}">Join the waitlist ${arrow}</a><a href="${at("/docs/")}">Read the docs</a><a href="${links.github}">See the source</a></p>
<figure>${picture("replay.webp", "The map replays a case: money leaves two wallets and reaches twelve token creators, launch by launch", 'fetchpriority="high"')}<figcaption>Twelve launches, replayed on the map. The case is made up, and it is in the repo for you to open.</figcaption></figure>
</section>
${shown("Follow the money", "The map puts the wallets that send money first at the left. Pick one and its whole trail lights up, with what it paid, to whom, and when.", "pick.webp", "A wallet is picked on the map, then found again in the campaign and in the graph", "/docs/map/")}
${shown("Find who stands behind it", "Burn walks upstream from every token creator. A wallet behind more than one launch gets a row, with the transfers that put it there.", "campaign.png", "The campaign view: one wallet stands behind eight of twelve launches", "/docs/campaign/")}
${shown("Weigh the evidence", "What was observed, what was derived and what is only suspected are never mixed. A claim without its transaction is shown as a gap.", "proof.png", "The proof view: two supports are backed by transactions, one is a gap, and one observation speaks against", "/docs/proof/")}
${shown("Put an agent on the case", "Any agent that speaks MCP can work in the same case. Every call is logged with its cost, and only a person can accept what it finds.", "agents.png", "The agents view: eleven calls, with one that timed out and one refused because the budget was spent", "/docs/agents/")}
<section class="check">
<h2>Don’t trust it. Check it.</h2>
<p>When Burn reads the chain it keeps the exact answer and its hash as a receipt. One command reads the chain again and says whether each receipt still holds. Anyone with a Solana endpoint can run it, on any provider.</p>
<div class="code"><pre tabindex="0"><code>burn verify ./the-case --rpc "$SOLANA_RPC_URL"</code></pre></div>
<a class="more" href="${at("/docs/verify/")}">What verify checks</a>
</section>
<section class="case">
<h2>A real case, replayed</h2>
<p>KYLIE: a token launch, from the first funding transfer to the first promotion 225 seconds after the mint.</p>
<figure>${funding}<figcaption>KYLIE deployer funding. 86 addresses, 203 transfer observations. Replay timing is compressed.</figcaption></figure>
<a class="more" href="${links.kylie}">Open the KYLIE case</a>
</section>
${waitlist("landing")}
`;
