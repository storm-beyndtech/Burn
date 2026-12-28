import { proseSkin } from "@burn/themes";
import {
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  PaneHeader,
  Toolbar,
  ToolbarGroup,
} from "@burn/ui";
import { Compartment, EditorState, StateField } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useEffect, useMemo, useRef, useState } from "react";
import { CodeViewer } from "../CodeViewer";
import { type CaseLinks, linksIn } from "../links";
import type { ViewerItem, ViewerProps } from "../types";
import { textOf, useFile } from "../useFile";
import type { Target } from "./blocks";
import { type Dress, dress, headingNamed } from "./dress";
import styles from "./MarkdownViewer.module.css";

export type MarkdownViewerProps = {
  /** The file's path: the pane's title, and where the note's own links start from. */
  path: string;
  /** The note as it is in the file. */
  source: string;
  /** A text file: its words as they are, in the same page. */
  plain?: boolean;
  /** What names point at. Leave it out while the case loads. */
  links?: CaseLinks | null;
  /** Opens a file, or picks something, that the note links to. */
  onOpen: (item: ViewerItem) => void;
  /** The line to bring into view and mark, counted from 1. A new object goes there again. */
  place?: { line?: number } | undefined;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

/** The note dressed. A field, because only a field may draw a block or hide a line's end. */
const dressing = (how: Dress) =>
  StateField.define<ReturnType<typeof dress>>({
    create: (state) => dress(state, how),
    update: (now, { docChanged, state }) => (docChanged ? dress(state, how) : now),
    provide: (field) => [EditorView.decorations.from(field, ({ decorations }) => decorations)],
  });

type PageProps = Pick<MarkdownViewerProps, "path" | "source" | "onOpen" | "place"> & {
  plain: boolean;
  links: CaseLinks | null;
};

function Page({ path, source, plain, links, onOpen, place }: PageProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const look = useRef(new Compartment());
  const go = useRef<(target: Target) => void>(() => {});
  const line = place?.line;

  const drawn = useMemo(
    () => dressing({ path, links, plain, place: line }),
    [path, links, plain, line],
  );

  go.current = (target) => {
    if (target.to === "item") onOpen(target.item);
    if (target.to !== "heading" || !view.current) return;
    const found = headingNamed(view.current.state.field(drawn).headings, target.heading);
    if (found) {
      view.current.dispatch({ effects: EditorView.scrollIntoView(found.from, { y: "start" }) });
    }
  };

  // The look is given again below whenever it changes, so a new one is no reason for a new editor.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above.
  useEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const follow = (event: Event) => {
      const link = event.target instanceof Element && event.target.closest("[data-target]");
      if (!link) return false;
      event.preventDefault();
      go.current(JSON.parse((link as HTMLElement).dataset.target as string));
      return true;
    };
    const made = new EditorView({
      parent,
      doc: source,
      extensions: [
        proseSkin(),
        plain ? EditorView.editorAttributes.of({ class: "md-typed" }) : [],
        look.current.of(drawn),
        EditorView.lineWrapping,
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        EditorView.contentAttributes.of({ "aria-label": path, role: "document", tabindex: "0" }),
        EditorView.domEventHandlers({
          click: follow,
          keydown: (event) => event.key === "Enter" && follow(event),
        }),
      ],
    });
    // It is a page to read, not a box to type in.
    for (const name of ["aria-multiline", "aria-readonly"]) made.contentDOM.removeAttribute(name);
    view.current = made;
    return () => {
      view.current = null;
      made.destroy();
    };
  }, [path, source, plain]);

  useEffect(() => {
    view.current?.dispatch({ effects: look.current.reconfigure(drawn) });
  }, [drawn]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the line is looked for again in a new text.
  useEffect(() => {
    const made = view.current;
    if (!made || place?.line === undefined) return;
    const { doc } = made.state;
    const { from } = doc.line(Math.min(Math.max(place.line, 1), doc.lines));
    made.dispatch({ effects: EditorView.scrollIntoView(from, { y: "center" }) });
  }, [place, path, source]);

  return <div ref={host} className={styles.text} data-testid="markdown-text" />;
}

/** A note as a page: its Markdown drawn, its links live, and its own characters one click away. */
export function MarkdownViewer({
  path,
  source,
  plain = false,
  links = null,
  onOpen,
  place,
  loading = false,
  error,
  onRetry,
  className,
}: MarkdownViewerProps) {
  const [raw, setRaw] = useState(false);
  const shown = error === undefined && !loading && source !== "";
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
  else if (shown && raw) {
    body = <CodeViewer untitled title={path} text={source} place={place} />;
  } else if (shown) body = <Page {...{ path, source, plain, links, onOpen, place }} />;
  return (
    <article
      data-testid="markdown-viewer"
      aria-label={path}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <PaneHeader
        title={path}
        {...(shown && {
          toolbar: (
            <Toolbar label="Note">
              <ToolbarGroup>
                <IconButton
                  icon="source"
                  label="Show the file's own text"
                  pressed={raw}
                  onClick={() => setRaw(!raw)}
                />
              </ToolbarGroup>
            </Toolbar>
          ),
        })}
      />
      {body}
    </article>
  );
}

export const isNoteFile = (path: string) => /\.(?:md|markdown|txt)$/i.test(path);

/** The viewer in a tab. The tab has the note's name, so this has its path. */
export function NoteTab({ item, index, read, onOpen }: ViewerProps) {
  const { value, ...rest } = useFile(item.id, read, textOf);
  const links = useMemo(() => index && linksIn(index), [index]);
  return (
    <MarkdownViewer
      path={item.id}
      source={value ?? ""}
      plain={/\.txt$/i.test(item.id)}
      links={links}
      onOpen={onOpen}
      place={item}
      {...rest}
    />
  );
}
