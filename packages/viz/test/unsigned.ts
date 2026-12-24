import type { CaseFile } from "@burn/case-model";

/** The same case with no signature in its transfer tables' rows, or in those `leaveOut` picks. */
export const unsignedTransfers = (
  files: readonly CaseFile[],
  leaveOut: (row: number) => boolean = () => true,
): CaseFile[] =>
  files.map((file) => {
    const [header = "", ...rows] = file.content.split("\n");
    const column = header.split(",").indexOf("signature");
    if (!file.path.endsWith(".csv") || column < 0) return file;
    const kept = rows.map((row, at) => {
      const cells = row.split(",");
      if (row && leaveOut(at)) cells[column] = "";
      return cells.join(",");
    });
    return { ...file, content: [header, ...kept].join("\n") };
  });
