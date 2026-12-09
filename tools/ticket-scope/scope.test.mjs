import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkCommit, expandBraces, globToRegExp, parseTickets, patternsFrom } from "./scope.mjs";

// A real-shape ticket file, in the generator's format.
const ticketFile = `# M02 · Chrome

### BW-02-08 · Chrome and Workspace host

- **Goal:** Fixed chrome.
- **Files touched:** \`packages/shell/{package.json,tsconfig.json}\`, \`packages/shell/src/chrome/{TitleBar,StatusBar}/{index.tsx,*.module.css}\`, \`apps/web/e2e/{workspace,smoke}.spec.ts\`
- **Depends on:** Surface (BW-02-C01)

### BW-02-C04 · Separator (atom)

- **Files touched:** \`packages/ui/src/atoms/Separator/{Separator.tsx,index.ts}\`, export line in \`packages/ui/src/atoms/index.ts\`

### BW-02-12 · Ticket scope check

- **Files touched:** \`tools/ticket-scope/**\`, \`package.json\` (the \`scope\` script only)
`;
const tickets = parseTickets([ticketFile]);
const commit = (subject, files) => ({ sha: "8340f24abcdef", subject, files });

describe("file lists", () => {
  it("expands every brace group", () => {
    assert.deepEqual(expandBraces("a/{b,c}/{d,e}"), ["a/b/d", "a/b/e", "a/c/d", "a/c/e"]);
  });

  it("keeps * inside one folder and lets ** cross folders", () => {
    assert.ok(globToRegExp("a/*.css").test("a/x.css"));
    assert.ok(!globToRegExp("a/*.css").test("a/b/x.css"));
    assert.ok(globToRegExp("tools/ticket-scope/**").test("tools/ticket-scope/deep/x.mjs"));
  });

  it("reads only path-like tokens, not words like `scope`", () => {
    assert.deepEqual(patternsFrom("`tools/x/**`, `package.json` (the `scope` script only)"), [
      "tools/x/**",
      "package.json",
    ]);
  });

  it("parses each ticket's Files touched", () => {
    assert.ok(tickets.get("BW-02-08")?.includes("packages/shell/src/chrome/TitleBar/index.tsx"));
    assert.ok(tickets.get("BW-02-C04")?.includes("packages/ui/src/atoms/index.ts"));
  });
});

describe("checkCommit", () => {
  it("passes a commit inside its ticket", () => {
    const files = [
      "packages/shell/src/chrome/TitleBar/TitleBar.module.css",
      "apps/web/e2e/smoke.spec.ts",
    ];
    assert.deepEqual(checkCommit(commit("feat(shell): BW-02-08 chrome", files), tickets), []);
  });

  it("fails an unlisted file, naming the commit, the ticket and the file", () => {
    const [problem, ...rest] = checkCommit(
      commit("feat(shell): BW-02-08 chrome", [
        "packages/shell/src/index.ts",
        "apps/web/src/App.tsx",
      ]),
      tickets,
    );
    assert.equal(rest.length, 1);
    assert.match(
      problem ?? "",
      /^8340f24 "feat\(shell\): BW-02-08 chrome": packages\/shell\/src\/index\.ts is not in BW-02-08's Files touched$/,
    );
  });

  it("fails a commit with no ticket ID", () => {
    assert.match(
      checkCommit(commit("chore: tidy", ["biome.json"]), tickets)[0] ?? "",
      /names no ticket ID/,
    );
  });

  it("fails a commit that names two tickets", () => {
    const problems = checkCommit(commit("feat: BW-02-08 and BW-02-12", ["package.json"]), tickets);
    assert.match(problems[0] ?? "", /a commit belongs to one ticket/);
  });

  it("fails a ticket ID that doesn't exist", () => {
    assert.match(
      checkCommit(commit("feat: BW-02-99 x", ["a.ts"]), tickets)[0] ?? "",
      /not a ticket/,
    );
  });

  it("always allows intake notes, ADRs and generated snapshots", () => {
    const files = [
      "docs/intake/replay-chrome.md",
      "docs/adr/ADR-028-second-chain-base.md",
      "apps/workshop/__vis__/linux/packages/ui/src/atoms/Text/Text.stories.tsx/default.png",
      "apps/web/e2e/frame.spec.ts-snapshots/frame-1440-linux.png",
      "packages/tokens/test/__snapshots__/tokens.test.ts.snap",
    ];
    assert.deepEqual(checkCommit(commit("feat(shell): BW-02-08 chrome", files), tickets), []);
  });

  it("allows the lockfile only for a ticket that lists a package.json", () => {
    assert.deepEqual(
      checkCommit(commit("feat(shell): BW-02-08 deps", ["pnpm-lock.yaml"]), tickets),
      [],
    );
    assert.equal(
      checkCommit(commit("feat(ui): BW-02-C04 separator", ["pnpm-lock.yaml"]), tickets).length,
      1,
    );
  });

  it("passes a handbook-only commit with or without an ID", () => {
    const files = [
      "docs/10-milestones.md",
      "docs/tickets/M02-chrome.md",
      "AGENTS.md",
      "CONTRIBUTING.md",
    ];
    assert.deepEqual(checkCommit(commit("docs: sync handbook", files), tickets), []);
  });

  it("doesn't let handbook files ride along in a code commit unless listed", () => {
    const files = ["packages/shell/src/chrome/TitleBar/index.tsx", "docs/10-milestones.md"];
    assert.equal(checkCommit(commit("feat(shell): BW-02-08 chrome", files), tickets).length, 1);
  });
});
