import { useEffect, useState } from "react";

/** An address the browser can draw a file from, for as long as it is on screen. It never leaves the page. */
export function useObjectUrl(bytes: Uint8Array | null, type: string): string | null {
  const [made, setMade] = useState<{ of: Uint8Array; url: string } | null>(null);
  useEffect(() => {
    if (!bytes) return;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    setMade({ of: bytes, url });
    return () => URL.revokeObjectURL(url);
  }, [bytes, type]);
  return made !== null && made.of === bytes ? made.url : null;
}
