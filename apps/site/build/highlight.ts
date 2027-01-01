import { safe } from "./html.ts";

type Rule = readonly [kind: string, match: RegExp];

const shell: readonly Rule[] = [
  ["comment", /#.*/y],
  ["string", /"[^"\n]*"|'[^'\n]*'/y],
  ["place", /<[^>\n]+>/y],
  ["variable", /\$\w+|[A-Z][A-Z0-9_]+(?==)/y],
  ["flag", /(?<=\s)--?[a-z][\w-]*/y],
  ["command", /(?<=^|[|&;]\s*)[a-z][\w.-]*/my],
  ["number", /(?<=\s)\d[\w:.-]*/y],
];
const json: readonly Rule[] = [
  ["key", /"(?:[^"\\]|\\.)*"(?=\s*:)/y],
  ["string", /"(?:[^"\\]|\\.)*"/y],
  ["number", /-?\d+(?:\.\d+)?/y],
  ["constant", /\b(?:true|false|null)\b/y],
  ["mark", /[{}[\],:]/y],
];
const text: readonly Rule[] = [["link", /\[\[[^\]\n]+\]\]/y]];
const markdown: readonly Rule[] = [
  ["comment", /^---$/my],
  ["key", /^[\w-]+(?=:)/my],
  ["heading", /^#{1,6} .*/my],
  ["link", /\[\[[^\]\n]+\]\]|\^[\w-]+/y],
  ["command", /\[![^\]\n]+\]/y],
  ["mark", /^>/my],
];

/** The languages the docs have code in. Another one stops the build until it has rules here. */
const languages: Readonly<Record<string, { label: string; rules: readonly Rule[] }>> = {
  sh: { label: "Terminal", rules: shell },
  json: { label: "JSON", rules: json },
  csv: { label: "CSV", rules: [["key", /(?<![\s\S])[^\n]+/y]] },
  md: { label: "Markdown", rules: markdown },
  text: { label: "Text", rules: text },
};

/** Code with a span round each part that has a meaning. Drawn when the site is built. */
export function highlight(code: string, language: string): { label: string; html: string } {
  const known = languages[language];
  if (!known) throw new Error(`no rules for code in ${language}`);
  let html = "";
  let plain = "";
  let at = 0;
  while (at < code.length) {
    let found: { kind: string; part: string } | undefined;
    for (const [kind, match] of known.rules) {
      match.lastIndex = at;
      const part = match.exec(code)?.[0];
      if (part) {
        found = { kind, part };
        break;
      }
    }
    if (found) {
      html += `${safe(plain)}<span class="t-${found.kind}">${safe(found.part)}</span>`;
      plain = "";
      at += found.part.length;
    } else plain += code[at++];
  }
  return { label: known.label, html: html + safe(plain) };
}
