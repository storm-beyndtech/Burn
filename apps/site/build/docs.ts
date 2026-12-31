/** The docs, in the order they are read. A page is `content/docs/<slug>.md`. */
export const docs = [
  { title: "Start", pages: ["index", "install", "first-case", "read-a-wallet", "rpc-urls"] },
  {
    title: "The workstation",
    pages: ["layout", "map", "graph", "timeline", "campaign", "proof", "files", "shortcuts"],
  },
  { title: "Evidence", pages: ["tiers", "receipts", "verify"] },
  { title: "Your case", pages: ["case-folder", "notes-and-claims", "transfers", "launches"] },
  { title: "Command line", pages: ["cli", "windows"] },
  { title: "Agents", pages: ["agents", "agent-tools", "proposals"] },
  { title: "The project", pages: ["how-its-built", "contributing", "security", "status", "faq"] },
] as const;

export const docPath = (slug: string) => (slug === "index" ? "/docs/" : `/docs/${slug}/`);
