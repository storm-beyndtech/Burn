// BW-07-07: the case's files by a few letters of their paths.
import type { CaseEntry } from "@burn/case-model";
import type { PaletteItem } from "@burn/ui";
import fuzzysort from "fuzzysort";

/** As many as anyone reads: more letters find the rest. */
export const LIMIT = 50;
/** Under this the letters are only scattered about the path. */
const LIKELY = 0.3;
/** Enough files, looked through often enough, for the browser to have made the search fast. */
const PRACTICE = { files: 500, times: 5 };

const nameAt = (path: string) => path.lastIndexOf("/") + 1;

/** A file as the palette lists it: its name, then the folder it is in. */
export function fileItem(path: string, marks: readonly number[] = []): PaletteItem {
  const at = nameAt(path);
  return {
    id: path,
    title: path.slice(at),
    path,
    marks: marks.filter((mark) => mark >= at).map((mark) => mark - at),
    ...(at > 0 && { category: path.slice(0, at - 1) }),
  };
}

type Match = { path: string; score: number; marks: readonly number[] };
/** The best first; of two as good, as the file list has them. */
const byScore = (a: Match, b: Match) =>
  Math.round((b.score - a.score) * 100) || (a.path < b.path ? -1 : 1);

type File = { path: string; name: string };

const options = { limit: LIMIT, threshold: LIKELY };

/** Finds among these files by name, and after those by the folders they are in. */
function finding(files: readonly File[]) {
  const names = fuzzysort.snapshot(files, { key: "name" });
  const whole = fuzzysort.snapshot(files, { key: "path" });
  // Each is made ready by the first search of it.
  fuzzysort.go("a", names, options);
  fuzzysort.go("a", whole, options);
  return (query: string): PaletteItem[] => {
    const named = fuzzysort
      .go(query, names, options)
      .map(({ obj: { path }, score, indexes }) => {
        return { path, score, marks: indexes.map((at) => at + nameAt(path)) };
      })
      .sort(byScore);
    const had = new Set(named.map(({ path }) => path));
    const placed =
      had.size >= LIMIT
        ? []
        : fuzzysort
            .go(query, whole, options)
            .map(({ obj: { path }, score, indexes }) => ({ path, score, marks: indexes }))
            .filter(({ path }) => !had.has(path))
            .sort(byScore);
    return [...named, ...placed].slice(0, LIMIT).map(({ path, marks }) => fileItem(path, marks));
  };
}

/**
 * Finds files by a few letters. The first searches are the slow ones, so they are done here, before
 * anyone types: a few of the files, with letters those have in their names and in their folders.
 */
export function fileFinder(entries: readonly CaseEntry[]) {
  const paths = entries.flatMap((entry) => (entry.kind === "file" ? [entry.path] : []));
  const files = paths.map((path) => ({ path, name: path.slice(nameAt(path)) }));
  const find = finding(files);
  const few = files.slice(0, PRACTICE.files);
  const { path, name } = few[0] ?? { path: "", name: "" };
  const practice = finding(few);
  for (let time = 0; time < PRACTICE.times; time += 1) {
    practice(name.slice(0, 3));
    practice(name.slice(0, 2) + name.slice(-6, -4));
    practice(path.slice(0, 3) + name.slice(0, 5));
  }
  return { paths, find };
}
