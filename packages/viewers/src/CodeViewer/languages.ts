import { jsonLanguage } from "@codemirror/lang-json";
import {
  foldInside,
  foldNodeProp,
  type Language,
  LRLanguage,
  StreamLanguage,
} from "@codemirror/language";
import { css } from "@codemirror/legacy-modes/mode/css";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { rust } from "@codemirror/legacy-modes/mode/rust";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { standardSQL } from "@codemirror/legacy-modes/mode/sql";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { html } from "@codemirror/legacy-modes/mode/xml";
import { yaml } from "@codemirror/legacy-modes/mode/yaml";
import { parser as javascriptParser } from "@lezer/javascript";
import { parser as pythonParser } from "@lezer/python";

/** `text` has no colours. The others are the languages case tools are written in, and their settings. */
export type CodeLanguage =
  | "json"
  | "text"
  | "python"
  | "javascript"
  | "typescript"
  | "sql"
  | "shell"
  | "powershell"
  | "html"
  | "css"
  | "yaml"
  | "toml"
  | "rust";

const python = LRLanguage.define({
  name: "python",
  parser: pythonParser.configure({
    props: [
      foldNodeProp.add({
        // From the colon to the end of the last line in it.
        Body: ({ from, to }, { doc }) => ({ from: from + 1, to: to === doc.length ? to : to - 1 }),
        "ArrayExpression DictionaryExpression TupleExpression": foldInside,
      }),
    ],
  }),
});

const folds = foldNodeProp.add({
  "Block ClassBody SwitchBody ObjectExpression ArrayExpression ObjectType": foldInside,
});
const javascript = LRLanguage.define({
  name: "javascript",
  parser: javascriptParser.configure({ dialect: "jsx", props: [folds] }),
});
const typescript = LRLanguage.define({
  name: "typescript",
  parser: javascriptParser.configure({ dialect: "jsx ts", props: [folds] }),
});

const languages: Readonly<Record<Exclude<CodeLanguage, "text">, Language>> = {
  json: jsonLanguage,
  python,
  javascript,
  typescript,
  sql: StreamLanguage.define(standardSQL),
  shell: StreamLanguage.define(shell),
  powershell: StreamLanguage.define(powerShell),
  html: StreamLanguage.define(html),
  css: StreamLanguage.define(css),
  yaml: StreamLanguage.define(yaml),
  toml: StreamLanguage.define(toml),
  rust: StreamLanguage.define(rust),
};

/** The languages whose blocks fold: the rest are read line by line, with no blocks known. */
export const folding: ReadonlySet<CodeLanguage> = new Set([
  "json",
  "python",
  "javascript",
  "typescript",
]);

export const grammarOf = (language: CodeLanguage): Language | null =>
  language === "text" ? null : languages[language];

const ENDINGS: Readonly<Record<string, CodeLanguage>> = {
  json: "json",
  jsonl: "json",
  ndjson: "json",
  canvas: "json",
  py: "python",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "typescript",
  sql: "sql",
  sh: "shell",
  bash: "shell",
  ps1: "powershell",
  html: "html",
  htm: "html",
  xml: "html",
  svg: "html",
  css: "css",
  yaml: "yaml",
  yml: "yaml",
  toml: "toml",
  rs: "rust",
};

/** By the ending, and for `page.json.gz` by the ending of what is inside. One value a line is JSON too. */
export function languageOf(path: string): CodeLanguage {
  const ending = /\.([a-z0-9]+)(?:\.gz)?$/i.exec(path)?.[1]?.toLowerCase();
  return (ending !== undefined && Object.hasOwn(ENDINGS, ending) && ENDINGS[ending]) || "text";
}

/** What a note calls the language of a code block: its name, or the ending of its files. */
export function languageNamed(word: string): CodeLanguage {
  const name = word.trim().toLowerCase();
  return Object.hasOwn(languages, name) ? (name as CodeLanguage) : languageOf(`.${name}`);
}
