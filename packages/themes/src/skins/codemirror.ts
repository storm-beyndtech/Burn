import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

/** What of a file's text takes which syntax token (04-design-tokens). */
const syntax = () =>
  HighlightStyle.define([
    { tag: [tags.keyword, tags.modifier], color: "var(--syntax-keyword)" },
    { tag: [tags.string, tags.special(tags.string)], color: "var(--syntax-string)" },
    { tag: tags.number, color: "var(--syntax-number)" },
    { tag: tags.comment, color: "var(--syntax-comment)" },
    { tag: tags.function(tags.variableName), color: "var(--syntax-function)" },
    { tag: [tags.typeName, tags.className], color: "var(--syntax-type)" },
    { tag: tags.variableName, color: "var(--syntax-variable)" },
    { tag: [tags.bool, tags.null, tags.atom], color: "var(--syntax-constant)" },
    { tag: tags.operator, color: "var(--syntax-operator)" },
    { tag: tags.punctuation, color: "var(--syntax-punctuation)" },
    { tag: tags.tagName, color: "var(--syntax-tag)" },
    { tag: [tags.attributeName, tags.propertyName], color: "var(--syntax-attribute)" },
  ]);

/**
 * Where the keyboard is. A click draws nothing: the whole pane lit up for it. A step further in
 * than other rings, as the line between two panes lies over a pane's first pixel.
 */
const ring = {
  "&.cm-focused": { outline: "none" },
  "&.cm-focused:has(.cm-content:focus-visible)": {
    outline: "var(--focus-width) solid var(--focus-ring)",
    outlineOffset: "calc(var(--focus-offset) - var(--border-width))",
  },
};

const theme = () =>
  EditorView.theme({
    "&": { height: "100%", color: "var(--text)", backgroundColor: "transparent" },
    ...ring,
    ".cm-scroller": {
      fontFamily: "var(--font-mono)",
      fontSize: "var(--text-sm)",
      lineHeight: "var(--leading-ui)",
      scrollbarColor: "transparent transparent",
      scrollbarWidth: "thin",
    },
    "&:hover .cm-scroller": { scrollbarColor: "var(--scrollbar-thumb) transparent" },
    ".cm-content": { padding: "var(--space-2) 0", caretColor: "var(--text)" },
    ".cm-line": { padding: "0 var(--pane-pad-x) 0 var(--space-2)" },
    // The line the pane sent someone to.
    ".cm-line.cm-place": { backgroundColor: "var(--selection-bg)" },
    ".cm-content ::selection": { backgroundColor: "var(--selection-bg)" },
    ".cm-gutters": {
      color: "var(--text-faint)",
      backgroundColor: "transparent",
      border: "none",
    },
    ".cm-foldGutter .cm-gutterElement": { cursor: "pointer" },
    ".cm-foldGutter .cm-gutterElement:hover": { color: "var(--text)" },
    ".cm-foldPlaceholder": {
      margin: "0 var(--space-half)",
      padding: "0 var(--space-1)",
      color: "var(--text-muted)",
      backgroundColor: "var(--surface-2)",
      border: "var(--border-width) solid var(--border)",
      borderRadius: "var(--radius-control)",
    },
  });

/**
 * BW-09-02: how CodeMirror draws. Every value is one of our CSS variables, so a theme switch
 * recolours an open file by itself: nothing is reconfigured, and scroll and folds stay.
 */
export const codeSkin = (): Extension => [theme(), syntaxHighlighting(syntax())];

const prose = () =>
  EditorView.theme({
    "&": { height: "100%", color: "var(--text)", backgroundColor: "transparent" },
    ...ring,
    ".cm-scroller": {
      fontFamily: "var(--font-ui)",
      fontSize: "var(--text-lg)",
      lineHeight: "var(--prose-line)",
      scrollbarColor: "transparent transparent",
      scrollbarWidth: "thin",
    },
    "&:hover .cm-scroller": { scrollbarColor: "var(--scrollbar-thumb) transparent" },
    // A text file is often a list of addresses, or lines set out by hand.
    "&.md-typed .cm-content": { fontFamily: "var(--font-mono)", fontSize: "var(--text-sm)" },
    // A column that can be read, in the middle of a wide pane.
    ".cm-content": {
      boxSizing: "border-box",
      width: "100%",
      maxWidth: "var(--prose-width)",
      margin: "0 auto",
      padding: "var(--space-6) var(--space-6) var(--space-8)",
      overflowWrap: "anywhere",
    },
    ".cm-content.cm-lineWrapping": { whiteSpace: "pre-wrap" },
    ".cm-line": { padding: "0" },
    ".cm-place": { backgroundColor: "var(--selection-bg)", borderRadius: "var(--radius-control)" },
    ".cm-content ::selection": { backgroundColor: "var(--selection-bg)" },
    // An empty line is the space between two paragraphs, not a line of its own.
    ".cm-line.md-blank": { lineHeight: "var(--space-3)" },

    ".md-h1, .md-h2, .md-h3, .md-h4, .md-h5, .md-h6": {
      fontWeight: "var(--weight-semibold)",
      lineHeight: "var(--leading-h1)",
    },
    ".cm-line.md-h1": { padding: "var(--space-2) 0 var(--space-1)", fontSize: "var(--text-h1)" },
    ".cm-line.md-h2": { padding: "var(--space-4) 0 var(--space-1)", fontSize: "var(--text-h2)" },
    ".cm-line.md-h3, .cm-line.md-h4, .cm-line.md-h5, .cm-line.md-h6": {
      padding: "var(--space-2) 0 0",
    },
    ".md-strong": { fontWeight: "var(--weight-semibold)" },
    ".md-em": { fontStyle: "italic" },
    ".md-strike": { color: "var(--text-muted)", textDecoration: "line-through" },
    ".md-aside": { color: "var(--text-faint)" },
    ".md-code, .md-key": { fontFamily: "var(--font-mono)", fontSize: "var(--text-sm)" },
    // The space two joined lines meet at: it goes when the page breaks there.
    ".md-join": { whiteSpace: "normal" },
    // An id is one word: it never breaks at its hyphen.
    ".md-whole": { whiteSpace: "nowrap" },
    ".md-link": {
      color: "inherit",
      textDecoration: "underline",
      textDecorationColor: "var(--text-faint)",
      textUnderlineOffset: "var(--space-1)",
      cursor: "pointer",
    },
    // A list of addresses would be a wall of lines.
    "&.md-typed .md-link:not(:hover)": { textDecorationColor: "var(--border-strong)" },
    // Out of the case, to the web.
    ".md-link[target]::after": { content: "'\\2009↗'", color: "var(--text-faint)" },
    ".md-link:hover": { textDecorationColor: "currentColor" },
    ".md-link:focus-visible": {
      outline: "var(--focus-width) solid var(--focus-ring)",
      outlineOffset: "var(--space-half)",
    },
    // A name with nothing behind it: the dashes a missing receipt has.
    ".md-missing": {
      color: "var(--text-muted)",
      textDecoration: "underline dashed var(--receipt-missing)",
      textUnderlineOffset: "var(--space-1)",
    },

    ".cm-line.md-item": {
      paddingInlineStart: "calc((var(--md-depth) + 1) * var(--space-6))",
    },
    ".md-mark": {
      display: "inline-block",
      boxSizing: "border-box",
      width: "var(--space-6)",
      marginInlineStart: "calc(-1 * var(--space-6))",
      paddingInlineEnd: "var(--space-2)",
      color: "var(--text-muted)",
      textAlign: "end",
    },
    ".md-task::before": {
      content: "''",
      display: "inline-block",
      boxSizing: "border-box",
      width: "var(--icon-sm)",
      height: "var(--icon-sm)",
      border: "var(--border-width) solid var(--text-faint)",
      borderRadius: "var(--radius-control)",
      verticalAlign: "text-bottom",
    },
    ".md-task": { position: "relative" },
    ".md-done::after": {
      content: "''",
      position: "absolute",
      insetInlineEnd: "calc(var(--space-2) + var(--space-1) + var(--border-width))",
      insetBlockStart: "calc(var(--space-1) + var(--border-width))",
      width: "var(--space-1)",
      height: "var(--space-2)",
      border: "solid var(--text)",
      borderWidth: "0 var(--border-width) var(--border-width) 0",
      transform: "rotate(45deg)",
    },

    ".cm-line.md-quote, .cm-line.md-callout": {
      paddingInlineStart: "var(--space-4)",
      borderInlineStart: "var(--space-half) solid var(--border-strong)",
    },
    ".cm-line.md-quote": { color: "var(--text-muted)" },
    ".cm-line.md-callout": { backgroundColor: "var(--surface-2)" },
    ".md-kind": {
      marginInlineEnd: "var(--space-2)",
      color: "var(--text-muted)",
      fontSize: "var(--text-sm)",
      fontWeight: "var(--weight-semibold)",
    },
    ".md-unproven": { color: "var(--receipt-missing)" },
    // The same three lines the map and the graph draw a claim with.
    ".cm-line.md-claim-derived": { borderInlineStartStyle: "dashed" },
    ".cm-line.md-claim-hypothesis": { borderInlineStartStyle: "dotted" },

    ".cm-line.md-block": {
      padding: "0 var(--space-3)",
      fontFamily: "var(--font-mono)",
      fontSize: "var(--text-sm)",
      backgroundColor: "var(--surface-2)",
    },
    ".cm-line.md-block-start": {
      paddingBlockStart: "var(--space-1)",
      borderStartStartRadius: "var(--radius-control)",
      borderStartEndRadius: "var(--radius-control)",
    },
    ".cm-line.md-block-end": {
      paddingBlockEnd: "var(--space-1)",
      borderEndStartRadius: "var(--radius-control)",
      borderEndEndRadius: "var(--radius-control)",
    },
    ".cm-line.md-rule": {
      height: "var(--space-6)",
      background:
        "linear-gradient(var(--border), var(--border)) center / 100% var(--border-width) no-repeat",
    },

    ".md-table": {
      padding: "var(--space-1) 0",
      overflowX: "auto",
      scrollbarColor: "transparent transparent",
      scrollbarWidth: "thin",
    },
    ".md-table:hover": { scrollbarColor: "var(--scrollbar-thumb) transparent" },
    ".md-table table": { borderCollapse: "collapse", fontSize: "var(--text-md)" },
    ".md-table th, .md-table td": {
      padding: "var(--space-1) var(--space-4) var(--space-1) 0",
      borderBlockEnd: "var(--border-width) solid var(--border)",
      textAlign: "start",
      verticalAlign: "top",
      overflowWrap: "break-word",
      whiteSpace: "pre-line",
    },
    ".md-table th": { color: "var(--text-muted)", fontWeight: "var(--weight-semibold)" },
    ".md-table [data-align=end]": { textAlign: "end", fontVariantNumeric: "tabular-nums" },
    ".md-table [data-align=center]": { textAlign: "center" },

    ".md-properties": {
      padding: "0 0 var(--space-4)",
      fontSize: "var(--text-md)",
    },
    ".md-properties dl": { margin: "0" },
    ".md-property": {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) minmax(0, 3fr)",
      gap: "var(--space-3)",
      padding: "var(--space-half) 0",
    },
    ".md-property[hidden]": { display: "none" },
    ".md-property dt": { color: "var(--text-muted)" },
    ".md-property dd": { margin: "0" },
    ".md-more": {
      padding: "var(--space-half) 0",
      color: "var(--text-muted)",
      font: "inherit",
      background: "none",
      border: "none",
      cursor: "pointer",
    },
    ".md-more:hover": { color: "var(--text)" },
    ".md-more:focus-visible": {
      outline: "var(--focus-width) solid var(--focus-ring)",
    },
  });

/** BW-09-C19: how CodeMirror draws a note to be read. Its words are the same; only their look is ours. */
export const proseSkin = (): Extension => [prose(), syntaxHighlighting(syntax())];
