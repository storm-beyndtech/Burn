import { docPath, docs } from "./docs.ts";
import { safe } from "./html.ts";
import { discord, github, menu, reticle, rugburn, theme, x } from "./icons.ts";
import { at, links, ORIGIN } from "./links.ts";
import type { Heading } from "./markdown.ts";

export interface Page {
  /** From the site's base, with a slash at both ends: `/docs/install/`. */
  path: string;
  title: string;
  description: string;
  html: string;
  /** What the rail marks as where the reader is. */
  section: "home" | "docs" | "cases" | "log" | "none";
  headings?: readonly Heading[];
}
export interface Assets {
  script: string;
  styles: readonly string[];
}

const nav = [
  ["Burn", "/", "home"],
  ["Docs", "/docs/", "docs"],
  ["Cases", "/cases/", "cases"],
  ["Build log", "/build-log/", "log"],
] as const;

/** Set before the page is drawn, so a light reader never sees it dark first. */
export const EARLY = `document.documentElement.dataset.theme=(()=>{try{return localStorage.getItem("burn.site.theme")}catch{return null}})()??(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")`;

const mark = (size: number) =>
  ["dark", "light"]
    .map(
      (theme) =>
        `<img class="on-${theme}" src="${at(`/burn-mark-on-${theme}.svg`)}" width="${size}" height="${size}" alt="">`,
    )
    .join("");

const rail = (page: Page) => {
  const main = nav
    .map(([label, to, section]) => {
      const here = section === page.section;
      return `<li><a href="${at(to)}"${here ? ' aria-current="page"' : ""}>${reticle}<span>${label}</span></a></li>`;
    })
    .join("");
  return `<nav class="rail" aria-label="Main"><ul>${main}</ul></nav>`;
};

const contents = (page: Page, titles: ReadonlyMap<string, string>) =>
  `<nav class="contents" aria-label="Docs">${docs
    .map(
      (group) =>
        `<section><h2>${group.title}</h2><ul>${group.pages
          .map((slug) => {
            const path = docPath(slug);
            return `<li><a href="${at(path)}"${path === page.path ? ' aria-current="page"' : ""}>${safe(titles.get(slug) ?? slug)}</a></li>`;
          })
          .join("")}</ul></section>`,
    )
    .join("")}</nav>`;

const socials = `<div class="socials"><a href="${links.x}" aria-label="Rugburn on X">${x}</a><a href="${links.discord}" aria-label="Rugburn on Discord">${discord}</a><a href="${links.github}" aria-label="Burn on GitHub">${github}</a><a href="${links.rugburn}" aria-label="Rugburn">${rugburn}</a></div>`;

const toggle = `<button type="button" class="theme" data-theme-toggle aria-label="Light theme" aria-pressed="false">${theme}</button>`;
const source = `<a class="source" href="${links.github}" aria-label="Burn on GitHub">${github}</a>`;
const folded = (inside: string) =>
  `<details class="menu"><summary aria-label="Menu">${menu}</summary><div>${inside}</div></details>`;

/** The frame of the front page, the build log and the form: the rail, and Rugburn's name below. */
const framed = (page: Page) => `<header class="side">
<div class="top"><a class="mark" href="${at("/")}" aria-label="Burn, home">${mark(46)}</a>${toggle}${source}${folded(rail(page))}</div>
<div class="wide">${rail(page)}</div>
</header>
<div class="page"><main id="main">${page.html}</main></div>
<footer>${socials}<div class="wordmark" role="img" aria-label="Rugburn"></div></footer>`;

/** The docs have a frame of their own: a bar, their own list, the page, and what is on it. */
const reading = (page: Page, titles: ReadonlyMap<string, string>, beside: string) => {
  const list = contents(page, titles);
  return `<header class="bar"><a class="mark" href="${at("/")}" aria-label="Burn, home">${mark(34)}</a><a class="name" href="${at("/docs/")}">Docs</a>${source}${toggle}${folded(list)}</header>
<div class="docs"><div class="list">${list}</div><main id="main">${page.html}</main>${beside}</div>`;
};

export function layout(page: Page, assets: Assets, titles: ReadonlyMap<string, string>): string {
  const title = page.section === "home" ? page.title : `${page.title} · Burn`;
  const here = `${ORIGIN}${at(page.path)}`;
  const inPage = (page.headings ?? []).filter((each) => each.level === 2);
  const beside =
    inPage.length > 1
      ? `<nav class="here" aria-label="On this page"><h2>On this page</h2><ul>${inPage
          .map((each) => `<li><a href="#${each.id}">${safe(each.text)}</a></li>`)
          .join("")}</ul></nav>`
      : "";
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(title)}</title>
<meta name="description" content="${safe(page.description)}">
<link rel="canonical" href="${here}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Burn">
<meta property="og:title" content="${safe(title)}">
<meta property="og:description" content="${safe(page.description)}">
<meta property="og:url" content="${here}">
<meta property="og:image" content="${ORIGIN}${at("/card.png")}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="${at("/burn-mark.svg")}">
<script>${EARLY}</script>
${assets.styles.map((each) => `<link rel="stylesheet" href="${at(`/${each}`)}">`).join("\n")}
<script type="module" src="${at(`/${assets.script}`)}"></script>
</head>
<body data-section="${page.section}">
<a class="skip" href="#main">Skip to the page</a>
${page.section === "docs" ? reading(page, titles, beside) : framed(page)}
</body>
</html>
`;
}
