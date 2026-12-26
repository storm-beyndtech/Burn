/** What a file that holds one compressed file is, as text: more would freeze the page. */
const LIMIT = 256 * 1024 * 1024;

export const isGzip = (path: string) => /\.gz$/i.test(path);

/** The file inside a `.gz`: raw reads are often kept that way. The file itself is never changed. */
export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const packed = new Response(bytes as BodyInit).body as ReadableStream<BufferSource>;
  const reader = packed.pipeThrough(new DecompressionStream("gzip")).getReader();
  try {
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      size += part.value.length;
      if (size > LIMIT) throw new RangeError("It is over 256 MB once unpacked.");
      chunks.push(part.value);
    }
  } catch (error) {
    if (error instanceof RangeError) throw error;
    throw new Error("It couldn't be unpacked: it isn't whole, or it isn't gzip.");
  } finally {
    reader.cancel().catch(() => {});
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}
