import { describe, expect, it } from "vitest";
import {
  type CaseSource,
  excluded,
  FixtureSource,
  type FixtureTree,
  InputManifest,
  manifestDigest,
  sealManifest,
} from "../src";

// BW-05-12: the sealed input manifest (ADR-032).

const NS = "SYN-MANIFEST-001";
const files: FixtureTree["files"] = {
  "00_CASE.md": "---\ncase_id: SYN-MANIFEST-001\n---\n# Case\n",
  "observations/OBS-001.md": "---\nid: OBS-001\n---\n# OBS-001\n",
  "data/derived/transfers.csv": "signature,source,target,lamports\n",
  "receipts/abc.response.json": '{"jsonrpc":"2.0","result":null,"id":1}',
  ".obsidian/workspace.json": '{"active":"OBS-001"}',
  ".burn/ui/layout.json": '{"split":0.4}',
  ".burn/cache/requests/x.json": "{}",
  ".env": "RPC_URL=https://example.invalid/?api-key=nope",
  "keys/provider-credentials.json": "{}",
  "manifests/input.json": "{}",
};

const seal = async (tree: FixtureTree["files"], network?: string) => {
  const result = await sealManifest(new FixtureSource({ files: tree }), {
    namespace: NS,
    network,
    self: "manifests/input.json",
  });
  if (!result.ok) throw new Error(`${result.reason}: ${result.paths.join(", ")}`);
  return result;
};

describe("the sealed input manifest", () => {
  it("holds the evidence and leaves out itself, caches, UI state and secrets", async () => {
    const { manifest, left } = await seal(files, "mainnet-beta");
    expect(manifest.files.map((file) => file.path)).toEqual([
      "00_CASE.md",
      "data/derived/transfers.csv",
      "observations/OBS-001.md",
      "receipts/abc.response.json",
    ]);
    expect(left).toEqual([
      { path: ".burn/cache/requests/x.json", reason: "cache" },
      { path: ".burn/ui/layout.json", reason: "ui-state" },
      { path: ".env", reason: "secret" },
      { path: ".obsidian/workspace.json", reason: "ui-state" },
      { path: "keys/provider-credentials.json", reason: "secret" },
      { path: "manifests/input.json", reason: "itself" },
    ]);
    expect(manifest.network).toBe("mainnet-beta");
    expect(manifest.files[0]).toMatchObject({ bytes: 41 });
    expect(InputManifest.safeParse(manifest).success).toBe(true);
  });

  it("says unknown when the case declares no network", async () => {
    expect((await seal(files)).manifest.network).toBe("unknown");
  });

  it("has a digest file order doesn't change", async () => {
    const reversed = Object.fromEntries(Object.entries(files).reverse());
    const a = await seal(files);
    const b = await seal(reversed);
    expect(b.digest).toBe(a.digest);
    const shuffled = { ...a.manifest, files: [...a.manifest.files].reverse() };
    expect(await manifestDigest(shuffled)).toBe(a.digest);
  });

  it("changes its digest for one changed byte of evidence, not for UI state", async () => {
    const base = await seal(files);
    const evidence = await seal({
      ...files,
      "receipts/abc.response.json": '{"jsonrpc":"2.0","result":0,"id":1}',
    });
    expect(evidence.digest).not.toBe(base.digest);
    const ui = await seal({
      ...files,
      ".obsidian/workspace.json": '{"active":"OBS-002"}',
      ".burn/ui/layout.json": '{"split":0.6}',
    });
    expect(ui.digest).toBe(base.digest);
  });

  it("rejects path traversal and colliding paths", async () => {
    const manifest = (await seal(files)).manifest;
    const entry = manifest.files[0];
    if (!entry) throw new Error("no file");
    expect(
      InputManifest.safeParse({ ...manifest, files: [{ ...entry, path: "../outside.md" }] })
        .success,
    ).toBe(false);
    expect(
      InputManifest.safeParse({
        ...manifest,
        files: [entry, { ...entry, path: entry.path.toUpperCase() }],
      }).success,
    ).toBe(false);

    const colliding = await sealManifest(
      new FixtureSource({ files: { "notes/Lead.md": "a", "notes/lead.md": "b" } }),
      { namespace: NS },
    );
    expect(colliding).toEqual({
      ok: false,
      reason: "collision",
      paths: ["notes/Lead.md", "notes/lead.md"],
    });

    const lying: CaseSource = {
      list: async () => [{ kind: "file", path: "../etc/passwd", size: 1 }],
      read: async () => new Uint8Array(1),
      watch: () => () => {},
    };
    expect(await sealManifest(lying, { namespace: NS })).toEqual({
      ok: false,
      reason: "invalid-path",
      paths: ["../etc/passwd"],
    });
  });

  it("says when a source can't read a consistent set", async () => {
    const source = new FixtureSource({ files });
    // An editor saves OBS-001 while the manifest is being read.
    const changing: CaseSource = {
      list: () => source.list(),
      read: async (path) => {
        const bytes = await source.read(path);
        if (path === "00_CASE.md")
          source.put("observations/OBS-001.md", "---\nid: OBS-001\n---\nEdited\n");
        return bytes;
      },
      watch: (listener) => source.watch(listener),
    };
    expect(await sealManifest(changing, { namespace: NS })).toEqual({
      ok: false,
      reason: "inconsistent",
      paths: ["observations/OBS-001.md"],
    });

    // A file whose bytes don't match the length the listing gave.
    const short: CaseSource = {
      list: async () => [{ kind: "file", path: "a.md", size: 10 }],
      read: async () => new Uint8Array(3),
      watch: () => () => {},
    };
    expect(await sealManifest(short, { namespace: NS })).toMatchObject({
      ok: false,
      reason: "inconsistent",
    });
  });

  it("names its exclusion rules", () => {
    // A note about a secret is evidence; a credentials file isn't.
    expect(excluded("notes/secret-meeting.md")).toBeNull();
    expect(excluded("config/secrets.yaml")).toBe("secret");
    expect(excluded("keys/wallet.pem")).toBe("secret");
    expect(excluded(".DS_Store")).toBe("system");
    expect(excluded(".git/config")).toBe("system");
  });
});
