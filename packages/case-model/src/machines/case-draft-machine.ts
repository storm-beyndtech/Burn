export type Source = { path: string; title: string; excerpt: string };
export type Draft = {
  id: string;
  revision: string;
  statement: string;
  scope: string;
  level: "observed" | "derived" | "hypothesis";
  sources: Source[];
};
export type CaseFiles = { manifest: string; evidence: string };
type ErrorKind = "preview" | "destination" | "export";
export type State =
  | { status: "editing"; error?: "preview" }
  | { status: "preparing" }
  | { status: "preview"; files: CaseFiles; error?: ErrorKind | undefined }
  | { status: "exporting"; files: CaseFiles }
  | { status: "saved"; files: CaseFiles }
  | { status: "disposed" };
export type Event =
  | { type: "prepare" }
  | { type: "prepared"; files: CaseFiles }
  | { type: "edit" }
  | { type: "export" }
  | { type: "saved" }
  | { type: "failed"; error?: ErrorKind }
  | { type: "dispose" };

export function transition(state: State, event: Event): State {
  if (state.status === "disposed") return state;
  if (event.type === "dispose") return { status: "disposed" };
  if (event.type === "prepare" && state.status === "editing") return { status: "preparing" };
  if (event.type === "prepared" && state.status === "preparing")
    return { status: "preview", files: event.files };
  if (event.type === "edit" && (state.status === "preview" || state.status === "saved"))
    return { status: "editing" };
  if (event.type === "export" && state.status === "preview")
    return { status: "exporting", files: state.files };
  if (event.type === "saved" && state.status === "exporting")
    return { status: "saved", files: state.files };
  if (event.type === "failed") {
    if (state.status === "preparing") return { status: "editing", error: "preview" };
    if (state.status === "exporting")
      return { status: "preview", files: state.files, error: event.error };
  }
  return state;
}

export function isReady(draft: Draft) {
  return Boolean(
    draft.id.trim() &&
      draft.revision.trim() &&
      draft.statement.trim() &&
      draft.scope.trim() &&
      draft.sources.length,
  );
}

/** Web Crypto and TextEncoder, typed narrowly: case-model has no DOM library. */
const platform = globalThis as unknown as {
  crypto?: { subtle?: { digest(algorithm: "SHA-256", data: Uint8Array): Promise<ArrayBuffer> } };
  TextEncoder: new () => { encode(text: string): Uint8Array };
};

export async function prepareCase(draft: Draft): Promise<CaseFiles> {
  const subtle = platform.crypto?.subtle;
  if (!isReady(draft) || !subtle) throw Error("Draft cannot be exported");
  const hash = async (text: string) =>
    Array.from(
      new Uint8Array(await subtle.digest("SHA-256", new platform.TextEncoder().encode(text))),
      (byte) => byte.toString(16).padStart(2, "0"),
    ).join("");
  const records = await Promise.all(
    draft.sources.map(async (source) => ({
      id: `SRC-${(await hash(source.path)).slice(0, 16)}`,
      title: source.title,
      source: source.path,
      excerpt: source.excerpt,
    })),
  );
  const evidence =
    JSON.stringify(
      {
        records,
        claims: [
          {
            id: "finding-1",
            statement: draft.statement.trim(),
            scope: draft.scope.trim(),
            level: draft.level,
            citations: records.map((record) => record.id),
          },
        ],
      },
      null,
      2,
    ) + "\n";
  const manifest =
    JSON.stringify(
      {
        version: 2,
        id: draft.id.trim(),
        revision: draft.revision.trim(),
        sha256: await hash(evidence),
      },
      null,
      2,
    ) + "\n";
  return { manifest, evidence };
}

/** What the caller runs after a step: build the preview, or write the previewed files. */
export type Effect = { type: "prepare" } | { type: "export"; files: CaseFiles };

/** `transition`, plus the effects to run. A refused event changes nothing and runs nothing. */
export function step(state: State, event: Event): { state: State; effects: Effect[] } {
  const next = transition(state, event);
  if (next === state) return { state, effects: [] };
  if (next.status === "preparing") return { state: next, effects: [{ type: "prepare" }] };
  if (next.status === "exporting")
    return { state: next, effects: [{ type: "export", files: next.files }] };
  return { state: next, effects: [] };
}
