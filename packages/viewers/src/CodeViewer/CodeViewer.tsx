import { codeSkin } from "@burn/themes";
import {
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  PaneHeader,
  Toolbar,
  ToolbarGroup,
} from "@burn/ui";
import { json } from "@codemirror/lang-json";
import {
  codeFolding,
  ensureSyntaxTree,
  foldEffect,
  foldGutter,
  foldKeymap,
  unfoldAll,
} from "@codemirror/language";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap, lineNumbers } from "@codemirror/view";
import { type RefObject, useEffect, useRef } from "react";
import { gunzip, isGzip } from "../gunzip";
import type { ViewerProps } from "../types";
import { useFile } from "../useFile";
import styles from "./CodeViewer.module.css";

export type CodeLanguage = "json" | "text";

export type CodeViewerProps = {
  /** The file's name: the pane's title, and what a screen reader calls the text. */
  title: string;
  /** The file as it is, never reformatted. */
  text: string;
  /** `json` has colours and folds. `text` has neither. */
  language?: CodeLanguage;
  readOnly?: boolean;
  /** Only the text, for a few lines inside another pane: no title, line numbers or folds. */
  bare?: boolean;
  /** The line to bring into view and mark, counted from 1. A new object goes there again. */
  place?: { line?: number } | undefined;
  /** Called with the whole text after an edit, when `readOnly` is false. */
  onChange?: (text: string) => void;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

/** How long folding may spend reading a long file first, in ms. */
const PARSE_LIMIT = 200;

/** Folds each list and object inside the outermost one, so what is left is the file's outline. */
function foldInner(view: EditorView) {
  const effects: StateEffect<{ from: number; to: number }>[] = [];
  const { state } = view;
  ensureSyntaxTree(state, state.doc.length, PARSE_LIMIT)?.iterate({
    enter: ({ name, from, to, node }) => {
      if (name !== "Object" && name !== "Array") return;
      if (node.parent?.name === "JsonText") return;
      if (to - from > 2) effects.push(foldEffect.of({ from: from + 1, to: to - 1 }));
      return false;
    },
  });
  view.dispatch({ effects });
}

const markLine = StateEffect.define<number>();
const lineMark = Decoration.line({ class: "cm-place" });
/** The line that was asked for, marked until another is. */
const marked = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(marks, { changes, effects }) {
    const at = effects.find((effect) => effect.is(markLine));
    return at ? Decoration.set([lineMark.range(at.value as number)]) : marks.map(changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

function goTo(view: EditorView, line: number) {
  const { from } = view.state.doc.line(Math.min(Math.max(line, 1), view.state.doc.lines));
  view.dispatch({
    effects: [markLine.of(from), EditorView.scrollIntoView(from, { y: "center" })],
  });
}

type EditorProps = Required<
  Pick<CodeViewerProps, "title" | "text" | "language" | "readOnly" | "bare">
> & {
  onChange: CodeViewerProps["onChange"];
  place: CodeViewerProps["place"];
  view: RefObject<EditorView | null>;
};

function Editor({ title, text, language, readOnly, bare, onChange, place, view }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  /** What the editor and its host last agreed on, so only an edit is reported. */
  const agreed = useRef("");
  const change = useRef(onChange);
  change.current = onChange;

  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    agreed.current = "";
    const made = new EditorView({
      parent,
      extensions: [
        codeSkin(),
        marked,
        bare ? [] : lineNumbers(),
        EditorView.lineWrapping,
        language === "json"
          ? [json(), bare ? [] : [codeFolding(), foldGutter(), keymap.of(foldKeymap)]]
          : [],
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
        EditorView.contentAttributes.of({
          "aria-label": title,
          ...(readOnly && { "aria-readonly": "true", tabindex: "0" }),
        }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          const next = update.state.doc.toString();
          if (next === agreed.current) return;
          agreed.current = next;
          change.current?.(next);
        }),
      ],
    });
    view.current = made;
    return () => {
      view.current = null;
      made.destroy();
    };
  }, [title, language, readOnly, bare, view]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new editor starts empty, so what makes one also fills it.
  useEffect(() => {
    const made = view.current;
    if (!made || text === agreed.current) return;
    // CodeMirror keeps every line break as one character; the file's own stay in the file.
    agreed.current = made.state.toText(text).toString();
    made.dispatch({ changes: { from: 0, to: made.state.doc.length, insert: text } });
  }, [text, title, language, readOnly, bare, view]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the line is looked for in the text once it is in.
  useEffect(() => {
    if (view.current && place?.line !== undefined && text !== "") goTo(view.current, place.line);
  }, [place, text, view]);

  return <div ref={host} className={styles.text} data-testid="code-text" />;
}

/** A file's text as it is, with line numbers, and colours and folds where the language has them. */
export function CodeViewer({
  title,
  text,
  language = "text",
  readOnly = true,
  bare = false,
  place,
  onChange,
  loading = false,
  error,
  onRetry,
  className,
}: CodeViewerProps) {
  const view = useRef<EditorView | null>(null);
  const shown = error === undefined && !loading && !(readOnly && text === "");
  let body = <EmptyState icon="info" title="This file is empty" />;
  if (error !== undefined) {
    body = (
      <ErrorState
        title="The file couldn't be read"
        detail={error}
        {...(onRetry !== undefined && { onRetry })}
      />
    );
  } else if (loading) body = <LoadingState rows={6} label="Loading the file" />;
  else if (shown) {
    body = <Editor {...{ title, text, language, readOnly, bare, onChange, place, view }} />;
  }
  return (
    <article
      data-testid="code-viewer"
      data-language={language}
      aria-label={title}
      className={[styles.root, bare && styles.bare, className].filter(Boolean).join(" ")}
    >
      {!bare && (
        <PaneHeader
          title={title}
          {...(shown &&
            language === "json" && {
              toolbar: (
                <Toolbar label="Folds">
                  <ToolbarGroup>
                    <IconButton
                      icon="chevron-right"
                      label="Fold all"
                      onClick={() => view.current && foldInner(view.current)}
                    />
                    <IconButton
                      icon="chevron-down"
                      label="Unfold all"
                      onClick={() => view.current && unfoldAll(view.current)}
                    />
                  </ToolbarGroup>
                </Toolbar>
              ),
            })}
        />
      )}
      {body}
    </article>
  );
}

/** By the ending, and for `page.json.gz` by the ending of what is inside. One value a line is JSON too. */
export const languageOf = (path: string): CodeLanguage =>
  /\.(?:json|jsonl|ndjson|canvas)(?:\.gz)?$/i.test(path) ? "json" : "text";

/** Bytes that aren't UTF-8 are an error: showing them with holes would misquote the file. */
function textOf(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("It isn't text (UTF-8).");
  }
}

async function unpackedText(bytes: Uint8Array): Promise<string> {
  const text = textOf(await gunzip(bytes));
  // A tar says so at this place. Run together, the files in it would read as one.
  if (text.startsWith("ustar", 257)) throw new Error("It is several files packed into one.");
  return text;
}

/** The viewer in a tab: any file of the case, read-only. The tab has its name, so this has its path. */
export function CodeTab({ item, read }: ViewerProps) {
  const { value, ...rest } = useFile(item.id, read, isGzip(item.id) ? unpackedText : textOf);
  return (
    <CodeViewer
      title={item.id}
      text={value ?? ""}
      language={languageOf(item.id)}
      place={item}
      {...rest}
    />
  );
}
