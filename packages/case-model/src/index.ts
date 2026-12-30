// @burn/case-model: the case types, their import from prepared-case v2, the case sources and the
// knowledge graph (ADR-021, ADR-022). Framework-free: no React, no DOM, no internal package; only
// zod and graphology (03-folder-structure, the ladder). The base tsconfig carries no DOM library,
// and dependency-cruiser's `l0-no-react` and `case-model-pure` rules fail any other import.

export * from "./graph/evidence-query";
export * from "./graph/extract";
export * from "./graph/identity";
export * from "./graph/incremental";
export * from "./graph/index";
export { createIndexHost, type IndexReply, type IndexRequest } from "./graph/index-host";
export * from "./graph/query";
export * from "./graph/snapshot";
export * from "./graph/types";
export * from "./graph/unresolved";
export * from "./import/flow-case";
export * from "./import/prepared-case-v2";
export * from "./links/parse";
export * as caseDraftMachine from "./machines/case-draft-machine";
export * as folderMachine from "./machines/folder-machine";
export * from "./model/manifest";
export * from "./model/references";
export * from "./model/window";
export * from "./patterns/detect";
export * from "./patterns/registry";
export * from "./patterns/types";
export * from "./proposals";
export * from "./schema/agent-run";
export * from "./schema/case";
export * from "./schema/chain";
export * from "./schema/coverage";
export * from "./schema/entity";
export * from "./schema/hypothesis";
export * from "./schema/manifest";
export * from "./schema/note";
export * from "./schema/prepared-case-v2";
export * from "./schema/primitives";
export * from "./schema/receipt";
export * from "./schema/reference";
export * from "./schema/window";
export * from "./sources/CaseSource";
export * from "./sources/contract";
export * from "./sources/FixtureSource";
