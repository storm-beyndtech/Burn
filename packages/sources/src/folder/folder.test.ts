import { describe, expect, it } from "vitest";
import { canPickFolder, ensurePermission, pickFolder } from "./pick";
import { type Entry, readFolderEntry } from "./read-entry";
import { createFolderSession } from "./session";

// A fake File System Access tree: folders are objects, files are strings.
type Tree = { [name: string]: Tree | string };

function fakeFile(name: string, text: string) {
  return {
    kind: "file" as const,
    name,
    getFile: async () => ({
      size: text.length,
      slice: (start: number, end: number) => ({ text: async () => text.slice(start, end) }),
    }),
  };
}

function fakeFolder(name: string, tree: Tree): FileSystemDirectoryHandle {
  const child = (entry: string) => tree[entry];
  const folder = {
    kind: "directory" as const,
    name,
    async getDirectoryHandle(entry: string) {
      const found = child(entry);
      if (typeof found !== "object")
        throw Object.assign(new Error(entry), { name: "NotFoundError" });
      return fakeFolder(entry, found);
    },
    async getFileHandle(entry: string) {
      const found = child(entry);
      if (typeof found !== "string")
        throw Object.assign(new Error(entry), { name: "NotFoundError" });
      return fakeFile(entry, found);
    },
    async *values() {
      for (const [entry, value] of Object.entries(tree)) {
        yield typeof value === "string" ? fakeFile(entry, value) : fakeFolder(entry, value);
      }
    },
  };
  return folder as unknown as FileSystemDirectoryHandle;
}

const vault = fakeFolder("case", {
  ".obsidian": { "app.json": "{}" },
  notes: { "b.md": "# B", "a.md": "# A", "photo.png": "binary" },
  "00_CASE.md": "# Case",
  "big.csv": "x".repeat(256 * 1024 + 10),
});

describe("readFolderEntry against a fake handle", () => {
  it("lists folders first, then files, by name, without dot entries", async () => {
    const root = await readFolderEntry(vault, [], "directory");
    expect(
      root.type === "directory" && root.entries.map((entry) => `${entry.kind}:${entry.name}`),
    ).toEqual(["directory:notes", "file:00_CASE.md", "file:big.csv"]);
  });

  it("reads supported text, truncates at 256KB, and refuses other files", async () => {
    expect(await readFolderEntry(vault, ["notes", "a.md"], "file")).toEqual({
      type: "text",
      text: "# A",
      truncated: false,
    });
    const big = await readFolderEntry(vault, ["big.csv"], "file");
    expect(big.type === "text" && [big.text.length, big.truncated]).toEqual([256 * 1024, true]);
    expect(await readFolderEntry(vault, ["notes", "photo.png"], "file")).toEqual({
      type: "unsupported",
    });
  });

  it("rejects a path that isn't there", async () => {
    await expect(readFolderEntry(vault, ["missing", "a.md"], "file")).rejects.toMatchObject({
      name: "NotFoundError",
    });
  });
});

describe("createFolderSession", () => {
  /** A reader whose results arrive when the test says so. */
  function controlledReader() {
    const pending: { path: readonly string[]; settle: () => void }[] = [];
    const read: typeof readFolderEntry = (_root, path) =>
      new Promise((resolve) =>
        pending.push({
          path,
          settle: () => resolve({ type: "text", text: path.join("/"), truncated: false }),
        }),
      );
    return { read, pending };
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("opens the root at once and shows what was read", async () => {
    const session = createFolderSession(vault);
    expect(session.state.status).toBe("loading");
    await flush();
    await flush();
    expect(session.state.status).toBe("ready");
  });

  it("drops a late read that a newer open replaced", async () => {
    const { read, pending } = controlledReader();
    const session = createFolderSession(vault, read);
    session.open(["notes", "a.md"], "file");
    session.open(["notes", "b.md"], "file");
    pending[2]?.settle();
    await flush();
    expect(session.state).toMatchObject({ status: "ready", path: ["notes", "b.md"] });
    pending[1]?.settle(); // the older read comes back last
    await flush();
    expect(session.state).toMatchObject({ status: "ready", path: ["notes", "b.md"] });
  });

  it("ignores reads after disposal and tells subscribers once", async () => {
    const { read, pending } = controlledReader();
    const session = createFolderSession(vault, read);
    const seen: string[] = [];
    session.subscribe((state) => seen.push(state.status));
    session.dispose();
    session.dispose();
    pending[0]?.settle();
    await flush();
    expect(session.state).toEqual({ status: "disposed" });
    expect(seen).toEqual(["disposed"]);
    session.open(["notes"], "directory");
    expect(pending).toHaveLength(1); // nothing new was read
  });

  it("reports a failed read as failed", async () => {
    const session = createFolderSession(vault);
    session.open(["missing.md"], "file");
    await flush();
    await flush();
    expect(session.state).toEqual({ status: "failed", path: ["missing.md"] });
  });
});

describe("picking and permission", () => {
  const handle = vault as unknown as Entry;

  it("offers the picker only where the browser has it", () => {
    expect(canPickFolder({})).toBe(false);
    expect(canPickFolder({ showDirectoryPicker: async () => handle })).toBe(true);
  });

  it("returns the folder, null on cancel, and rejects anything else", async () => {
    const modes: string[] = [];
    const picked = await pickFolder("read", {
      showDirectoryPicker: async (options: { mode: string }) => {
        modes.push(options.mode);
        return handle;
      },
    });
    expect([picked, modes]).toEqual([handle, ["read"]]);
    const abort = Object.assign(new Error("cancelled"), { name: "AbortError" });
    expect(
      await pickFolder("read", { showDirectoryPicker: () => Promise.reject(abort) }),
    ).toBeNull();
    const denied = Object.assign(new Error("blocked"), { name: "SecurityError" });
    await expect(
      pickFolder("read", { showDirectoryPicker: () => Promise.reject(denied) }),
    ).rejects.toBe(denied);
    await expect(pickFolder("read", {})).rejects.toThrow(/can't open a local folder/);
  });

  it("uses a granted permission, asks when it must, and respects a refusal", async () => {
    const asks: string[] = [];
    const askable = (query: string, answer: string) =>
      ({
        queryPermission: async () => query,
        requestPermission: async () => {
          asks.push(answer);
          return answer;
        },
      }) as unknown as FileSystemHandle;
    expect(await ensurePermission(askable("granted", "denied"))).toBe(true);
    expect(asks).toEqual([]);
    expect(await ensurePermission(askable("prompt", "granted"))).toBe(true);
    expect(await ensurePermission(askable("prompt", "denied"))).toBe(false);
    expect(await ensurePermission({} as FileSystemHandle)).toBe(true); // a fresh picker handle
  });
});
