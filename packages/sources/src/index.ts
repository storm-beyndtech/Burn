// @burn/sources: the CaseSource adapters that do I/O (ADR-022): the browser folder adapter (M4),
// ApiSource (M11) and FolderSource (M16). Unlike case-model it has the DOM library, because these
// adapters touch browser and network APIs. It may import @burn/case-model; case-model never imports
// it (dependency-cruiser's `case-model-pure` rule), and nothing above it on the ladder is imported
// here (`sources-downward-only`).

export * from "./folder";
