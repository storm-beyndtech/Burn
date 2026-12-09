// BW-02-12: every commit in a PR stays inside its own ticket (12-agent-rules, "One PR per
// milestone, one ticket per commit"). The rules are pure functions so the tests can cover
// them without git; the CLI at the bottom feeds them the branch's commits.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TICKET_ID = /BW-\d{2}-C?\d{2}/g;
const HANDBOOK = [/^docs\//, /^AGENTS\.md$/, /^CONTRIBUTING\.md$/];
// Allowed in any ticket's commit: intake notes, ADRs and generated snapshots.
const ALWAYS = [
  /^docs\/intake\/[^/]+\.md$/,
  /^docs\/adr\/[^/]+\.md$/,
  /^apps\/workshop\/__vis__\//,
  /(^|\/)__snapshots__\//,
  /(^|\/)[^/]+-snapshots\//,
];

/** Expands `{a,b}` groups, innermost first, into every combination. */
export function expandBraces(pattern) {
  const group = /\{([^{}]*)\}/.exec(pattern);
  if (!group) return [pattern];
  const head = pattern.slice(0, group.index);
  const tail = pattern.slice(group.index + group[0].length);
  return group[1].split(",").flatMap((part) => expandBraces(head + part + tail));
}

/** `**` crosses folders, `*` stays inside one; everything else is literal. */
export function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^$()|[\]\\]/g, "\\$&");
  const source = escaped.replaceAll("**", "\0").replaceAll("*", "[^/]*").replaceAll("\0", ".*");
  return new RegExp(`^${source}$`);
}

/** The path patterns in a "Files touched" line: backticked tokens that look like paths. */
export function patternsFrom(filesLine) {
  return [...filesLine.matchAll(/`([^`]+)`/g)]
    .map((match) => match[1].trim())
    .filter((token) => !token.includes(" ") && /[./]/.test(token))
    .flatMap(expandBraces);
}

/** Parses the ticket files in docs/tickets into a map of ID to path patterns. */
export function parseTickets(markdownFiles) {
  const tickets = new Map();
  for (const text of markdownFiles) {
    const sections = text.split(/^### /m).slice(1);
    for (const section of sections) {
      const id = /^(BW-\d{2}-C?\d{2}) · /.exec(section)?.[1];
      const files = /^- \*\*Files touched:\*\* (.+)$/m.exec(section)?.[1];
      if (id && files) tickets.set(id, patternsFrom(files));
    }
  }
  return tickets;
}

const isHandbook = (file) => HANDBOOK.some((rule) => rule.test(file));

/**
 * Checks one commit. Returns a list of problems; an empty list means the commit is in scope.
 * @param {{ sha: string, subject: string, files: string[] }} commit
 * @param {Map<string, string[]>} tickets
 */
export function checkCommit(commit, tickets) {
  const where = `${commit.sha.slice(0, 7)} "${commit.subject}"`;
  if (commit.files.length > 0 && commit.files.every(isHandbook)) return [];
  const ids = [...new Set(commit.subject.match(TICKET_ID) ?? [])];
  if (ids.length === 0) return [`${where}: names no ticket ID`];
  if (ids.length > 1) return [`${where}: names ${ids.join(", ")}; a commit belongs to one ticket`];
  const [id] = ids;
  const patterns = tickets.get(id);
  if (!patterns) return [`${where}: ${id} is not a ticket in docs/tickets`];
  const rules = patterns.map(globToRegExp);
  const listsPackageJson = patterns.some((pattern) => pattern.endsWith("package.json"));
  return commit.files
    .filter((file) => !ALWAYS.some((rule) => rule.test(file)))
    .filter((file) => !(file === "pnpm-lock.yaml" && listsPackageJson))
    .filter((file) => !rules.some((rule) => rule.test(file)))
    .map((file) => `${where}: ${file} is not in ${id}'s Files touched`);
}

export function checkCommits(commits, tickets) {
  return commits.flatMap((commit) => checkCommit(commit, tickets));
}

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

export function readBranch(root, base) {
  const mergeBase = git(["merge-base", base, "HEAD"], root);
  const shas = git(["rev-list", "--reverse", "--no-merges", `${mergeBase}..HEAD`], root);
  return shas
    ? shas.split("\n").map((sha) => ({
        sha,
        subject: git(["log", "-1", "--format=%s", sha], root),
        files: git(["diff-tree", "--no-commit-id", "--name-only", "-r", "--root", sha], root)
          .split("\n")
          .filter(Boolean),
      }))
    : [];
}

export function readTickets(root) {
  const folder = join(root, "docs", "tickets");
  return parseTickets(
    readdirSync(folder)
      .filter((name) => name.endsWith(".md"))
      .map((name) => readFileSync(join(folder, name), "utf8")),
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const flag = process.argv.indexOf("--base");
  const base = flag > -1 ? process.argv[flag + 1] : (process.env.SCOPE_BASE ?? "origin/main");
  const commits = readBranch(root, base);
  const problems = checkCommits(commits, readTickets(root));
  if (problems.length) {
    process.stderr.write(`Ticket scope: ${problems.length} problem(s)\n${problems.join("\n")}\n`);
    process.exitCode = 1;
  } else {
    process.stdout.write(
      `Ticket scope: ${commits.length} commit(s) since ${base}, each inside its ticket.\n`,
    );
  }
}
