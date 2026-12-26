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

const theme = () =>
  EditorView.theme({
    "&": { height: "100%", color: "var(--text)", backgroundColor: "transparent" },
    "&.cm-focused": {
      outline: "var(--focus-width) solid var(--focus-ring)",
      outlineOffset: "var(--focus-offset)",
    },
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
