import { CodeTab } from "./CodeViewer";
import { isTableFile, TableTab } from "./CsvViewer";
import { ImageTab, isImageFile } from "./ImageViewer";
import { isNoteFile, NoteTab } from "./MarkdownViewer";
import { isPdfFile, PdfTab } from "./PdfViewer";
import { isReceiptFile, ReceiptTab } from "./ReceiptViewer";
import type { Viewer, ViewerItem } from "./types";

/**
 * Every viewer, most particular first: the first that can open an item does. Adding a viewer is its
 * own folder and one line here.
 */
export const viewers: readonly Viewer[] = [
  {
    id: "receipt",
    title: "Receipt",
    icon: "receipt",
    canOpen: ({ type, id }) => type === "file" && isReceiptFile(id),
    component: ReceiptTab,
  },
  {
    id: "image",
    title: "Picture",
    icon: "info",
    canOpen: ({ type, id }) => type === "file" && isImageFile(id),
    component: ImageTab,
  },
  {
    id: "pdf",
    title: "PDF",
    icon: "info",
    canOpen: ({ type, id }) => type === "file" && isPdfFile(id),
    component: PdfTab,
  },
  {
    id: "note",
    title: "Note",
    icon: "open-file",
    canOpen: ({ type, id }) => type === "file" && isNoteFile(id),
    component: NoteTab,
  },
  {
    id: "table",
    title: "Table",
    icon: "open-file",
    canOpen: ({ type, id }) => type === "file" && isTableFile(id),
    component: TableTab,
  },
  // Any file is text until it says it isn't, so this one comes last.
  {
    id: "code",
    title: "Text",
    icon: "info",
    canOpen: ({ type }) => type === "file",
    component: CodeTab,
  },
];

/** The viewers as the shell's openers registry takes them, in the same order. */
export const viewerOpeners = (from: readonly Viewer[] = viewers) =>
  from.map(({ id, canOpen }) => ({
    viewerId: id,
    canOpen: (item: ViewerItem) => canOpen(item),
  }));
