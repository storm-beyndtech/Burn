import { type Extraction, emptyExtraction } from "./extraction";
import { extractLaunches, isLaunchFile } from "./launches";
import { extractNote } from "./note";
import { extractTransactions, isTransactionFile } from "./transactions";
import { extractTransfers, isTransferTable } from "./transfers";

export type { Extraction } from "./extraction";
export { parseFrontmatter } from "./frontmatter";
export { extractLaunches, isLaunchFile } from "./launches";
export { extractNote } from "./note";
export { extractTransactions, isTransactionFile } from "./transactions";
export { extractTransfers, isTransferTable } from "./transfers";

/**
 * Picks the extractor for a file: Markdown notes, CSV tables with transfer columns, JSON launch
 * lists, and transactions saved as the node answered them. Other files hold nothing the graph reads yet and give an empty extraction.
 */
export function extractFile(path: string, content: string): Extraction {
  if (/\.(md|markdown)$/i.test(path)) return extractNote(path, content);
  if (
    /\.csv$/i.test(path) &&
    isTransferTable(content.slice(0, content.indexOf("\n") + 1 || undefined))
  ) {
    return extractTransfers(path, content);
  }
  if (isTransactionFile(path, content)) return extractTransactions(path, content);
  if (isLaunchFile(path, content)) return extractLaunches(path, content);
  return emptyExtraction();
}
