import { createHash } from "node:crypto";
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { docPath, docs } from "../build/docs.ts";
import { home } from "../build/home.ts";
import { safe } from "../build/html.ts";
import { type Assets, EARLY, layout, type Page } from "../build/layout.ts";
import { at, BASE, links, ORIGIN } from "../build/links.ts";
import { address, render, split } from "../build/markdown.ts";

const here = join(import.meta.dirname, "..");
const out = join(here, "dist");
const site = join(out, BASE);
const read = (...path: string[]) => readFile(join(here, ...path), "utf8");

// What Vite made: the names carry a hash, so they are read, never guessed.
const made = JSON.parse(await readFile(join(site, "assets.json"), "utf8"));
const entry = made["src/main.ts"];
const assets: Assets = { script: entry.file, styles: entry.css ?? [] };
await rm(join(site, "assets.json"));

const pages: Page[] = [];
pages.push({
  path: "/",
  title: "Burn, the verifiable forensics workstation for Solana",
  description:
    "Burn is the open-source, verifiable forensics workstation and agent harness for Solana. Follow the money, keep the proof, and let anyone check it.",
  html: home(await read("assets", "kylie-funding.svg")),
  section: "home",
});

const order = docs.flatMap((group) => group.pages.map((slug) => ({ slug, group: group.title })));
const written = new Map(
  await Promise.all(
    order.map(async ({ slug }) => [slug, split(await read("content/docs", `${slug}.md`))] as const),
  ),
);
const left = (await readdir(join(here, "content/docs"))).filter(
  (file) => !written.has(file.replace(/\.md$/, "")),
);
if (left.length > 0) throw new Error(`docs no list names: ${left.join(", ")}`);
const titles = new Map([...written].map(([slug, { fields }]) => [slug, fields.title ?? slug]));

for (const [i, { slug, group }] of order.entries()) {
  const { fields, body } = written.get(slug) ?? split("");
  const { html, headings } = render(body);
  const step = (to: { slug: string } | undefined, which: string) =>
    to
      ? `<a class="${which}" href="${at(docPath(to.slug))}"><small>${which === "next" ? "Next" : "Before"}</small>${safe(titles.get(to.slug) ?? "")}</a>`
      : "<span></span>";
  pages.push({
    path: docPath(slug),
    title: fields.title ?? slug,
    description: fields.description ?? "",
    section: "docs",
    headings,
    html: `<article class="prose"><p class="kicker">${group}</p><h1>${safe(fields.title ?? "")}</h1><p class="lead">${safe(fields.description ?? "")}</p>${html}</article><nav class="steps" aria-label="Before and next">${step(order[i - 1], "before")}${step(order[i + 1], "next")}</nav><p class="edit"><a href="${links.github}/edit/main/apps/site/content/docs/${slug}.md">Improve this page</a></p>`,
  });
}

const log = (await readdir(join(here, "content/log"))).sort().reverse();
const entries = await Promise.all(
  log.map(async (file) => ({
    slug: file.replace(/\.md$/, ""),
    ...split(await read("content/log", file)),
  })),
);
pages.push({
  path: "/build-log/",
  title: "Build log",
  description: "What changed in Burn, when, and where to check it.",
  section: "log",
  html: `<article class="prose log"><h1>Build log</h1><p class="lead">What changed, when, and where to check it.</p>${entries
    .map(({ slug, fields, body }) => {
      const prs = (fields.pulls ?? "").split(/\s+/).filter(Boolean);
      return `<section id="${slug}"><p class="kicker"><time datetime="${fields.date}">${fields.date}</time>${prs.map((pr) => ` <a href="${links.github}/pull/${pr}">#${pr}</a>`).join("")}</p><h2><a href="#${slug}">${safe(fields.title ?? "")}</a></h2>${render(body).html}</section>`;
    })
    .join("")}</article>`,
});
pages.push({
  path: "/404/",
  title: "Nothing here",
  description: "That page isn’t on this site.",
  section: "none",
  html: `<article class="prose"><h1>Nothing here</h1><p>That page isn’t on this site. Try the <a href="${at("/docs/")}">docs</a>.</p></article>`,
});

for (const page of pages) {
  const file = join(site, page.path, "index.html");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, layout(page, assets, titles));
}
await cp(join(site, "404/index.html"), join(out, "404.html"));
await rm(join(site, "404"), { recursive: true });

// Every link to this site has to land on a page, and on a heading that is there.
const ids = new Map(
  pages.map((page) => [
    at(page.path),
    new Set([...page.html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])),
  ]),
);
const lost = pages.flatMap((page) =>
  [...page.html.matchAll(/ href="([^"]+)"/g)].flatMap(([, to = ""]) => {
    if (/^(?:https?:|mailto:)/.test(to)) return [];
    const [path = "", id] = to.split("#");
    const held = ids.get(path === "" ? at(page.path) : path);
    return held && (id === undefined || id === "" || held.has(id)) ? [] : [`${page.path}: ${to}`];
  }),
);
if (lost.length > 0) throw new Error(`links to nowhere:\n${lost.join("\n")}`);
const repo = join(here, "../..");
for (const { body } of written.values())
  for (const [, to = ""] of body.matchAll(/\]\((repo:[^)#]+)/g))
    await readFile(join(repo, to.slice("repo:".length))).catch((error) => {
      if (error.code !== "EISDIR") throw new Error(`not in the repo: ${address(to)}`);
    });

// The drawings and pictures. The pictures are the README's own, so there is one copy of each. The
// stills are for a reader who asked for less movement.
for (const file of [
  "burn-mark.svg",
  "burn-mark-on-dark.svg",
  "burn-mark-on-light.svg",
  "rugburn-wordmark.svg",
  "replay-still.webp",
  "pick-still.webp",
])
  await cp(join(here, "assets", file), join(site, file));
for (const file of ["replay.webp", "pick.webp", "campaign.png", "proof.png", "agents.png"])
  await cp(join(repo, ".github/readme", file), join(site, file));

// The light theme is the workstation's own.
const light = JSON.parse(
  await readFile(join(repo, "packages/themes/src/themes/rugburn-light.json"), "utf8"),
);
const [sheet = ""] = assets.styles;
const css = await readFile(join(site, sheet), "utf8");
await writeFile(
  join(site, sheet),
  `${css}\n[data-theme=light]{color-scheme:light;${Object.entries(light.colors)
    .map(([name, value]) => `--${name}:${value}`)
    .join(";")}}`,
);

const hash = createHash("sha256").update(EARLY).digest("base64");
await writeFile(
  join(out, "_headers"),
  `/*
  Content-Security-Policy: default-src 'none'; script-src 'self' 'sha256-${hash}'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src ${new URL(links.waitlist).origin}; form-action ${new URL(links.waitlist).origin}; base-uri 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
${BASE}/assets/*
  Cache-Control: public, max-age=31536000, immutable
`,
);
await writeFile(
  join(out, "_redirects"),
  `/ ${at("/")} 302
/docs/* ${at("/docs/")}:splat 302
${at("/docs/build-log/")} ${at("/build-log/")} 301
${at("/replay/*")} ${links.kylie} 302
${at("/workstation/*")} ${at("/")} 302
`,
);
await writeFile(
  join(out, "robots.txt"),
  `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`,
);
await writeFile(
  join(out, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages
    .filter((page) => page.section !== "none")
    .map((page) => `<url><loc>${ORIGIN}${at(page.path)}</loc></url>`)
    .join("")}</urlset>\n`,
);
process.stdout.write(`${pages.length} pages in dist${BASE}\n`);
