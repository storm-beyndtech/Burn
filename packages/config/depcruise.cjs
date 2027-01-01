const packagePath = "(?:^|/)packages/";
const sourcePath = (name) => `${packagePath}${name}/src/`;
const rule = (name, from, to) => ({ name, severity: "error", from, to });
const downward = (name, from, forbidden) =>
  rule(name, { path: from }, { path: `${packagePath}(?:${forbidden})/` });
const isolated = (name, directory, exceptions = []) =>
  rule(
    name,
    { path: `${directory}([^/]+)/` },
    { path: `${directory}(?!(?:$1${exceptions.map((item) => `|${item}`).join("")})/)[^/]+/` },
  );
const fence = (name, library, allowed) =>
  rule(`fence-${name}`, { pathNot: allowed }, { path: `(?:^|/)(?:${library})(?:/|$)` });

module.exports = {
  forbidden: [
    rule("no-circular", {}, { circular: true }),
    rule(
      "l0-no-react",
      { path: sourcePath("(?:tokens|case-model)") },
      { path: "(?:^|/)(?:react|react-dom)(?:/|$)" },
    ),
    downward("tokens-downward-only", sourcePath("tokens"), "(?!tokens/)[^/]+"),
    downward(
      "themes-icons-downward-only",
      sourcePath("(?:themes|icons)"),
      "ui|case-model|sources|fixtures|viewers|viz|shell",
    ),
    downward("ui-domain-free", sourcePath("ui"), "case-model|sources|fixtures|viewers|viz|shell"),
    rule(
      "atoms-no-up",
      { path: `${sourcePath("ui")}atoms/` },
      { path: `${sourcePath("ui")}(?:molecules|organisms)/` },
    ),
    rule(
      "molecules-no-up",
      { path: `${sourcePath("ui")}molecules/` },
      { path: `${sourcePath("ui")}organisms/` },
    ),
    isolated("atoms-isolated", `${sourcePath("ui")}atoms/`, [
      "Icon",
      "VisuallyHidden",
      "Spinner",
      "Tooltip",
    ]),
    isolated("organisms-isolated", `${sourcePath("ui")}organisms/`),
    // Molecules compose acyclically under the current 03-folder-structure contract.
    rule(
      "case-model-pure",
      { path: sourcePath("case-model") },
      { pathNot: `${sourcePath("case-model")}|(?:^|/)(?:zod|graphology)(?:/|$)` },
    ),
    downward("sources-downward-only", sourcePath("sources"), "ui|viewers|viz|shell"),
    downward("viewers-no-viz-shell", sourcePath("viewers"), "viz|shell"),
    downward("viz-no-viewers-shell", sourcePath("viz"), "viewers|shell"),
    isolated("viz-views-isolated", `${sourcePath("viz")}views/`),
    isolated("shell-views-isolated", `${sourcePath("shell")}views/`),
    rule(
      "apps-barrels-only",
      { path: "(?:^|/)apps/[^/]+/" },
      { path: `${packagePath}[^/]+/src/(?!index\\.[cm]?[jt]sx?$).+\\.[cm]?[jt]sx?$` },
    ),
    fence("radix", "@radix-ui/[^/]+", sourcePath("ui")),
    // BW-07-19: what may stand over the workspace (08-guardrails, "The fence"), and nothing else.
    fence(
      "overlays",
      "@radix-ui/react-(?:dialog|alert-dialog|popover|hover-card|dropdown-menu|context-menu)",
      `${sourcePath("ui")}(?:organisms/CommandPalette|molecules/(?:Dialog|Menu|Popover))/`,
    ),
    fence("drawers", "vaul|react-modal-sheet|react-spring-bottom-sheet", "^$"),
    fence("lucide", "lucide-react", `${sourcePath("icons")}sets/lucide\\.ts$`),
    fence("material-icons", "material-icon-theme", `${packagePath}icons/scripts/`),
    fence("dockview", "dockview-react", `${sourcePath("shell")}chrome/Workspace/`),
    fence("arborist", "react-arborist", `${sourcePath("ui")}organisms/FileTree/`),
    fence(
      "tanstack",
      "@tanstack/(?:react-table|react-virtual)",
      `${sourcePath("ui")}organisms/DataTable/`,
    ),
    fence("cmdk", "cmdk", `${sourcePath("ui")}organisms/CommandPalette/`),
    fence("sonner", "sonner", `${sourcePath("ui")}molecules/Toast/`),
    fence(
      "codemirror",
      "@codemirror/[^/]+|@lezer/[^/]+",
      `${sourcePath("viewers")}|${sourcePath("themes")}skins/codemirror\\.ts$|^apps/site/build/markdown\\.ts$`,
    ),
    fence("shiki", "shiki", `${sourcePath("viewers")}|${sourcePath("themes")}syntax/`),
    fence(
      "markdown",
      "unified|remark-[^/]+|rehype-[^/]+",
      `${sourcePath("viewers")}MarkdownViewer/`,
    ),
    fence("sigma", "sigma", sourcePath("viz")),
    fence(
      "graphology",
      "graphology|graphology-[^/]+",
      `${sourcePath("case-model")}graph/|${sourcePath("viz")}`,
    ),
    fence("charts", "@visx/[^/]+|d3-[^/]+", sourcePath("viz")),
    fence("zustand", "zustand", `${sourcePath("viz")}store/|${sourcePath("shell")}state/`),
    fence(
      "zod",
      "zod",
      `${sourcePath("case-model")}|${sourcePath("themes")}schema\\.ts$|${sourcePath("shell")}layout/envelope\\.ts$`,
    ),
    fence("fuzzysort", "fuzzysort", `${sourcePath("shell")}palette/`),
    fence("tauri", "@tauri-apps/[^/]+", "(?:^|/)apps/desktop/"),
    fence("terminal", "xterm(?:\\.js)?|@xterm/[^/]+", `${sourcePath("viewers")}Terminal/`),
  ],
  options: {
    doNotFollow: { path: "(?:^|/)node_modules/" },
    // Only the repo's own build output. Installed libraries often resolve into their dist/
    // folders, and excluding those would hide them from every fence.
    exclude: {
      path: "^(?:packages|apps)/[^/]+/(?:dist|coverage|\\.turbo)/|^apps/[^/]+/(?:test-results|playwright-report)/",
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "types", "default"],
    },
  },
};
