import {
  ErrorState,
  IconButton,
  LoadingState,
  PaneHeader,
  ScrollArea,
  Text,
  Toolbar,
  ToolbarGroup,
} from "@burn/ui";
import { useState } from "react";
import type { ViewerProps } from "../types";
import { useFile } from "../useFile";
import { useObjectUrl } from "../useObjectUrl";
import styles from "./ImageViewer.module.css";

export type ImageViewerProps = {
  /** Where the browser reads the picture from; null while there is nothing to draw. */
  src: string | null;
  /** The file's name or path: the pane's title, and what a screen reader calls the picture. */
  alt: string;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  onRetry?: () => void;
  className?: string;
};

/** Each step in or out, and how far they go. */
const STEP = 1.5;
const LEAST = 0.1;
const MOST = 16;

/** A picture, whole in the pane until it is asked for larger, and then scrolled. */
export function ImageViewer({
  src,
  alt,
  loading = false,
  error,
  onRetry,
  className,
}: ImageViewerProps) {
  /** Null fits it to the pane; a number is its size against its own pixels. */
  const [zoom, setZoom] = useState<number | null>(null);
  const [own, setOwn] = useState<{ width: number; height: number } | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const wrong = error ?? (src !== null && broken === src ? "It isn't a picture." : undefined);
  const shown = wrong === undefined && !loading && src !== null;
  const by = (step: number) => setZoom((now) => Math.min(MOST, Math.max(LEAST, (now ?? 1) * step)));
  const picture = shown && (
    <img
      src={src}
      alt={alt}
      className={styles.picture}
      {...(zoom !== null && own && { width: own.width * zoom, height: own.height * zoom })}
      onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) =>
        setOwn({ width, height })
      }
      onError={() => setBroken(src)}
    />
  );

  return (
    <article
      data-testid="image-viewer"
      data-zoom={zoom ?? "fit"}
      aria-label={alt}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <PaneHeader
        title={alt}
        {...(shown && {
          toolbar: (
            <Toolbar label="Size">
              {own && (
                <span className={styles.size}>
                  <Text size="xs" tone="faint">
                    {own.width} × {own.height}
                  </Text>
                </span>
              )}
              <ToolbarGroup>
                <IconButton icon="zoom-out" label="Smaller" onClick={() => by(1 / STEP)} />
                <IconButton icon="zoom-in" label="Larger" onClick={() => by(STEP)} />
                <IconButton icon="fit" label="Fit" onClick={() => setZoom(null)} />
              </ToolbarGroup>
            </Toolbar>
          ),
        })}
      />
      {wrong !== undefined ? (
        <ErrorState
          title="The picture couldn't be read"
          detail={wrong}
          {...(error !== undefined && onRetry !== undefined && { onRetry })}
        />
      ) : shown ? (
        zoom === null ? (
          <div className={styles.fit}>{picture}</div>
        ) : (
          <ScrollArea axis="both" className={styles.stage as string}>
            {picture}
          </ScrollArea>
        )
      ) : (
        <LoadingState rows={6} label="Loading the picture" />
      )}
    </article>
  );
}

const types: Readonly<Record<string, string>> = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  // Drawn as a picture, so nothing written in it can run.
  svg: "image/svg+xml",
  webp: "image/webp",
};
const endingOf = (path: string) => /\.([^./]+)$/.exec(path)?.[1]?.toLowerCase() ?? "";
export const isImageFile = (path: string) => Object.hasOwn(types, endingOf(path));
const same = (bytes: Uint8Array) => bytes;

/** The viewer in a tab. */
export function ImageTab({ item, read }: ViewerProps) {
  const { value, loading, ...rest } = useFile(item.id, read, same);
  const src = useObjectUrl(value, types[endingOf(item.id)] ?? "");
  return <ImageViewer key={item.id} src={src} alt={item.id} loading={loading} {...rest} />;
}
