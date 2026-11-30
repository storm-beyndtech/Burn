import { resolve } from "node:path";

const typescriptSource = (path) => /\.[cm]?tsx?$/i.test(path);

export function boundaryIssues(report, { expected, diagnostics, version, root }) {
  const issues = [];
  const normalise = (path) => {
    const absolute = resolve(root, path).replaceAll("\\", "/");
    return process.platform === "win32" ? absolute.toLowerCase() : absolute;
  };

  if (!/^6\./.test(version)) {
    issues.push(`unsupported-typescript: expected approved 6.x compiler, received ${version}`);
  }
  if (
    /missing-tsc-transpiler|(?:skip\w*|unsupported|not supported)[^\n]*typescript|typescript[^\n]*(?:skip\w*|unsupported|not supported)/i.test(
      diagnostics,
    )
  ) {
    issues.push("skipped-typescript: dependency-cruiser reported incomplete TypeScript parsing");
  }
  if (!report || !Array.isArray(report.modules) || !Array.isArray(report.summary?.violations)) {
    return [...issues, "invalid-boundary-report: dependency-cruiser output is incomplete"];
  }
  const scanned = new Set(report.modules.map((module) => normalise(module.source)));
  for (const path of expected) {
    if (!scanned.has(normalise(path)))
      issues.push(`skipped-typescript: source not inspected: ${path}`);
  }
  for (const module of report.modules) {
    for (const dependency of module.dependencies ?? []) {
      if (
        dependency.couldNotResolve &&
        (typescriptSource(module.source) || typescriptSource(dependency.module)) &&
        !/\.css$/i.test(dependency.module)
      ) {
        issues.push(`unresolved-typescript: ${module.source} -> ${dependency.module}`);
      }
    }
  }
  for (const violation of report.summary.violations) {
    if (violation.rule.severity !== "info") {
      issues.push(`${violation.rule.name}: ${violation.from} -> ${violation.to}`);
    }
  }
  return issues;
}
