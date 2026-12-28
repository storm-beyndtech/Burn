import { EmptyState, ErrorState, LoadingState, PaneHeader } from "@burn/ui";
import type { ViewerProps } from "../types";
import { useFile } from "../useFile";
import { useObjectUrl } from "../useObjectUrl";
import styles from "./PdfViewer.module.css";

export type PdfViewerProps = {
  /** Where the browser reads the document from; null while there is nothing to draw. */
  src: string | null;
  /** The file's name or path. */
  title: string;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  onRetry?: () => void;
  /** Whether the browser can draw a PDF itself. */
  supported?: boolean;
  className?: string;
};

/** A PDF in the browser's own reader: its pages, search and zoom are the reader's. */
export function PdfViewer({
  src,
  title,
  loading = false,
  error,
  onRetry,
  supported = true,
  className,
}: PdfViewerProps) {
  let body = <LoadingState rows={6} label="Loading the document" />;
  if (error !== undefined)
    body = (
      <ErrorState
        title="The document couldn't be read"
        detail={error}
        {...(onRetry !== undefined && { onRetry })}
      />
    );
  else if (!supported)
    body = <EmptyState icon="info" title="This browser can't show a PDF inside a page" />;
  else if (!loading && src !== null)
    body = <iframe src={src} title={title} className={styles.page} data-testid="pdf-page" />;
  return (
    <article
      data-testid="pdf-viewer"
      aria-label={title}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <PaneHeader title={title} />
      {body}
    </article>
  );
}

export const isPdfFile = (path: string) => /\.pdf$/i.test(path);

/** A file that only calls itself a PDF would open as whatever it is. */
function pdf(bytes: Uint8Array): Uint8Array {
  if (new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-")) return bytes;
  throw new Error("It isn't a PDF.");
}

/** The viewer in a tab. */
export function PdfTab({ item, read }: ViewerProps) {
  const { value, loading, ...rest } = useFile(item.id, read, pdf);
  const src = useObjectUrl(value, "application/pdf");
  return (
    <PdfViewer
      src={src}
      title={item.id}
      loading={loading}
      supported={navigator.pdfViewerEnabled !== false}
      {...rest}
    />
  );
}
