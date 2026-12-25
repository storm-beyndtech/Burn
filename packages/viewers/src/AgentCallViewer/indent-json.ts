/**
 * JSON opened out over lines, or null when the text isn't JSON. Only the space between its parts
 * changes: parsing and writing it again would round a number past 2^53, and an amount must read
 * exactly as it was sent.
 */
export function indentJson(text: string): string | null {
  try {
    JSON.parse(text);
  } catch {
    return null;
  }
  // Strings whole, then each mark, then anything else up to the next mark: a number or a word.
  const parts = text.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  let depth = 0;
  let out = "";
  const line = () => `\n${"  ".repeat(depth)}`;
  parts.forEach((part, at) => {
    const closes = part === "}" || part === "]";
    const opened = parts[at - 1] === "{" || parts[at - 1] === "[";
    if (closes) {
      depth--;
      out += opened ? part : line() + part;
      return;
    }
    if (opened) out += line();
    if (part === "{" || part === "[") depth++;
    out += part;
    if (part === ",") out += line();
    if (part === ":") out += " ";
  });
  return out;
}
