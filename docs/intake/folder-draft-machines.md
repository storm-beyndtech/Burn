# Intake: folder and case-draft state machines

- **Ticket:** BW-04-07 (the pure part); BW-04-09 takes the I/O part.
- **Sources:** the fork, burn-release at `c586911063d9e7585d7262f65d2f821f1882f55b`, `packages/app/src/burn/`:

  | File | SHA-256 | Last change |
  |---|---|---|
  | `case-draft-machine.ts` | `e4b12cccbf03d05c27166b1893c840b0e5f194b631bf60100eadcb1a898ba306` | `c06f973845` feat(burn): export reviewed drafts as prepared cases |
  | `case-draft-machine.test.ts` | `543c944ba6584f9207d535c4d355a6594dcb9d0d2611d026dc98795b73100a33` | same |
  | `folder-machine.ts` | `e7e860f683f1b8d599b7b9b367fed533362ac7bf8fa420a52b77361c2d7ee0aa` | `995ec14e1a` feat(burn): browse ordinary case folders locally |
  | `folder-machine.test.ts` | `5db9bef42cf24087476eab88b0117feb61f4dd16595700c42cbfe3fbe51dc8a4` | same |

- **Purpose:**
  - The folder machine opens one path at a time; a late read can't replace the current selection, and nothing revives a closed vault.
  - The draft machine exports only a previewed snapshot, keeps it when an export is cancelled, and ignores a late write after closing.
  
  Both are the fork's tested behaviour for opening ordinary folders and drafting a prepared case (BURN-CASE-FORMAT.md).
- **Provenance and licence:** Burn files under the fork's `LICENSE-BURN` (Apache-2.0), committed as "Burn by Rugburn". The fork's README names `packages/app/src/burn` as Burn's own code. They are not upstream OpenCode files, so no MIT header applies (ADR-024).
- **Destination:**
  - `packages/case-model/src/machines/folder-machine.ts` and `case-draft-machine.ts`;
  - the two tests in `packages/case-model/test/` (the `case-model-pure` boundary rule keeps vitest out of `src/`, as BW-04-03 and BW-04-04 found).
  
  `readFolderEntry` goes to `packages/sources/src/folder/` in BW-04-09.
- **Approval:** pending. Copy only after Storm approves this note.

## Permitted changes (planned)

1. **The I/O split (the ticket's goal):**
   - `folder-machine.ts` loses `readFolderEntry` and its `/// <reference lib="dom.asynciterable" />`; both go to BW-04-09.
   - `Entry`, now `FileSystemDirectoryHandle | FileSystemFileHandle`, becomes a type parameter, so the machine holds whatever entry the adapter gives it and case-model needs no DOM types.
   - `transition` is unchanged.
2. **Effects (the ticket's goal):** each file gains a `step(state, event)` that returns `{ state, effects }`, the effects the caller has to run:
   - folder machine: opening a path → `read` that path; disposing → `release`;
   - draft machine: `prepare` → run `prepareCase`; `export` → write the previewed files.
   
   `step` calls the unchanged `transition` and emits an effect only when the state actually moved, so a refused event runs nothing. New tests cover it.
3. **Platform typing:** `prepareCase` uses `crypto.subtle` and `TextEncoder`. case-model has no DOM library, so it reaches them through a narrowly typed `globalThis`, as `importPreparedCaseV2` does (BW-04-02). Type-only; the hashing and the bytes don't change.
4. **Tests:** `bun:test` → `vitest`, and the import path `./x` → `../src/machines/x`. No assertion changes.
5. **Formatting:** Biome (semicolons, line breaks) and type-only changes the strict compiler options need, each listed under "Changes made".

## Issues found before the copy

1. **BW-04-07's file list has no test path.** It needs `packages/case-model/test/{folder-machine,case-draft-machine}.test.ts`.
2. **BW-04-09's acceptance relies on tests that don't exist.** It says "the fork's folder-machine tests that touched I/O pass here against a fake handle". The fork's only folder-machine test exercises `transition` and nothing else, so no fork test touches I/O. BW-04-09 will need new tests for `readFolderEntry` against a fake handle. Its acceptance should say that.
3. **`prepareCase` overlaps BW-04-02's export.** Both write the two v2 files in the same layout, `JSON.stringify(…, null, 2)` plus a newline. `prepareCase` builds them from a draft; `exportPreparedCaseV2` builds them from an imported case. They agree byte for byte today. Merging them would be a refactor, which is out of this ticket, so the overlap is only recorded here.

## Not brought in

| Item | Why |
|---|---|
| `readFolderEntry` | browser I/O; BW-04-09 |
| `case-draft.tsx`, `folder-browser.tsx`, `vault.js`, `vault.jsx`, `evidence.js` | Solid UI and browser I/O, out of scope ("Folder UI; browser I/O") |
