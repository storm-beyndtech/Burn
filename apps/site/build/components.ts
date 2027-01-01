import { highlight } from "./highlight.ts";
import { safe } from "./html.ts";

const svg = (inner: string, box = 16) =>
  `<svg viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const copy = `<button type="button" data-copy aria-label="Copy">${svg('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2A1 1 0 0 0 9.5 2.5h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>')}${svg('<path d="m3 8.5 3.2 3.2L13 5"/>')}</button>`;

export function code(source: string, language: string): string {
  if (language === "tree") return tree(source);
  const { label, html } = highlight(source, language);
  return `<div class="code"><div class="head"><span>${label}</span>${copy}</div><pre tabindex="0"><code>${html}</code></pre></div>`;
}

const folder = svg('<path d="M2 4.5h4l1.5 1.5H14v7H2z"/>');
const file = svg('<path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/>');

/** A folder drawn from its indented names. Two spaces or more separate a name from what it holds. */
function tree(source: string): string {
  const rows = source
    .trimEnd()
    .split("\n")
    .map((line) => {
      const [, indent = "", name = "", note = ""] =
        /^(\s*)(\S+(?: \S+)*)(?:\s{2,}(.+))?$/.exec(line) ?? [];
      if (!name) throw new Error(`a line of a folder with no name: "${line}"`);
      return `<li style="--depth:${indent.length / 2}">${name.endsWith("/") ? folder : file}<span>${safe(name)}</span>${note ? `<small>${safe(note)}</small>` : ""}</li>`;
    });
  return `<ul class="tree">${rows.join("")}</ul>`;
}

const notes: Readonly<Record<string, string>> = {
  note: svg('<circle cx="8" cy="8" r="6"/><path d="M8 7.5v3.5M8 5v.1"/>'),
  tip: svg(
    '<path d="M6 11.5h4M6.5 14h3M8 2a4.2 4.2 0 0 0-2.4 7.6c.3.3.4.9.4 1.9h4c0-1 .1-1.6.4-1.9A4.2 4.2 0 0 0 8 2z"/>',
  ),
  warning: svg('<path d="M8 2.5 14.5 13.5h-13z"/><path d="M8 6.5v3.5M8 12v.1"/>'),
};
export function callout(kind: string, body: string): string {
  const icon = notes[kind];
  if (!icon) throw new Error(`no callout called ${kind}`);
  return `<aside class="callout ${kind}">${icon}<div>${body}</div></aside>`;
}

/** Tabs that need no script: each is a radio button and its panel. */
export const tabs = (group: number, all: readonly { name: string; html: string }[]) =>
  `<div class="tabs">${all
    .map(
      ({ name }, i) =>
        `<label><input type="radio" name="tabs-${group}"${i === 0 ? " checked" : ""}>${safe(name)}</label>`,
    )
    .join("")}${all.map(({ html }) => `<div class="panel">${html}</div>`).join("")}</div>`;

export const cards = (all: readonly { title: string; to: string; text: string }[]) =>
  `<ul class="cards">${all
    .map(
      ({ title, to, text }) =>
        `<li><a href="${safe(to)}"><b>${safe(title)}</b><span>${safe(text)}</span></a></li>`,
    )
    .join("")}</ul>`;

const keys = /\b(?:(?:Ctrl|Alt|Shift|Cmd)\+)+(?:\\|arrow|[A-Z0-9]\b)/g;
const key = (each: string) => `<kbd>${each}</kbd>`;

/** `Ctrl+K` as keys. `html` is a page's text, and what is inside a tag or code is left alone. */
export const pressed = (html: string) =>
  html
    .split(/(<code[\s\S]*?<\/code>|<[^>]+>)/)
    .map((part, i) =>
      i % 2 ? part : part.replace(keys, (all) => all.split("+").map(key).join("")),
    )
    .join("");

/** A cell of a table whose heading is "Key". */
export const keyed = (html: string) =>
  pressed(html)
    .replace(/<code>([^<]+)<\/code>/g, (_, each) => key(each))
    .replace(/^(Enter|Escape|Arrow keys)$/, (each) => key(each));

/** A cell of a table whose heading is "State": a dot says how far it is before the word does. */
export const state = (html: string) =>
  `<span class="state ${/^(?:Working|Read|Skipped)/.test(html) ? "done" : /^Next/.test(html) ? "next" : "later"}">${html}</span>`;

/** What the map draws, as the map draws it. */
const shapes: Readonly<Record<string, string>> = {
  disc: '<circle cx="14" cy="8" r="5" fill="currentColor"/>',
  square: '<rect x="9.5" y="3.5" width="9" height="9" fill="currentColor"/>',
  ring: '<circle cx="14" cy="8" r="5"/>',
  "dashed-ring": '<circle cx="14" cy="8" r="5" stroke-dasharray="2.2 2"/>',
  crowd:
    '<rect x="3" y="3" width="22" height="10" rx="5"/><path d="M8 8h.01M12 8h.01M16 8h.01M20 8h.01" stroke-width="2.4"/>',
  solid: '<path d="M1 8h26"/>',
  dashed: '<path d="M1 8h26" stroke-dasharray="6 4"/>',
  dotted: '<path d="M1 8h26" stroke-dasharray=".1 4" stroke-width="2"/>',
  short: '<path d="M1 8h26" stroke-dasharray="2.5 3.5" opacity=".55"/>',
};
export const drawn = (text: string) =>
  text.replace(/:([a-z-]+): /g, (all, name) => {
    const shape = shapes[name];
    if (!shape) throw new Error(`no shape called ${all}`);
    return `<svg class="shape" viewBox="0 0 28 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${shape}</svg>`;
  });
