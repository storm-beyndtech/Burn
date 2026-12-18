/**
 * Isolated V2 investigation presentation model.
 * This is not a provider adapter or an operator-attribution engine.
 */
export type EvidenceLevel = "observed" | "derived" | "hypothesis";

export interface EvidenceReference {
  id: string;
  source: string;
  level: EvidenceLevel;
  description: string;
  signature?: string;
  slot?: number;
  limitation?: string;
  /** Public evidence-room artifact that presents this reference. */
  artifact?: EvidenceArtifactId;
}

export type EvidenceArtifactId = "sequence" | "topology" | "buyers" | "exit";

export interface InvestigationObject {
  id: string;
  label: string;
  kind: "wallet" | "funding-event" | "operation";
  evidenceIds: string[];
}

export interface InvestigationRelation {
  id: string;
  from: string;
  to: string;
  label: string;
  evidenceIds: string[];
  level: EvidenceLevel;
}

export interface InvestigationEvent {
  id: string;
  timestamp: string;
  title: string;
  description: string;
  objectIds: string[];
  evidenceIds: string[];
}

export interface InvestigationFixture {
  id: string;
  title: string;
  disclaimer: string;
  objects: InvestigationObject[];
  relations: InvestigationRelation[];
  events: InvestigationEvent[];
  evidence: EvidenceReference[];
}

export interface WorkspaceSelection {
  objectId: string | null;
  eventId: string | null;
}

export type WorkspaceAction =
  | { type: "select-object"; id: string | null }
  | { type: "select-event"; id: string | null }
  | { type: "clear-selection" };

export const initialWorkspaceSelection: WorkspaceSelection = {
  objectId: null,
  eventId: null,
};

export function reduceWorkspaceSelection(
  state: WorkspaceSelection,
  action: WorkspaceAction,
): WorkspaceSelection {
  switch (action.type) {
    case "select-object":
      return { objectId: action.id, eventId: null };
    case "select-event":
      return { objectId: null, eventId: action.id };
    case "clear-selection":
      return initialWorkspaceSelection;
    default:
      return state;
  }
}

/** Pure selectors: every view resolves its focus from one selection. */
export function selectedEvidenceIds(
  fixture: InvestigationFixture,
  selection: WorkspaceSelection,
): string[] {
  if (selection.eventId) {
    return fixture.events.find((event) => event.id === selection.eventId)?.evidenceIds ?? [];
  }
  if (!selection.objectId) return [];
  const object = fixture.objects.find((item) => item.id === selection.objectId);
  const related = fixture.relations.filter(
    (relation) => relation.from === selection.objectId || relation.to === selection.objectId,
  );
  return Array.from(
    new Set([
      ...(object?.evidenceIds ?? []),
      ...related.flatMap((relation) => relation.evidenceIds),
    ]),
  );
}

export function selectedObjectIds(
  fixture: InvestigationFixture,
  selection: WorkspaceSelection,
): string[] {
  if (selection.objectId) return [selection.objectId];
  if (!selection.eventId) return [];
  return fixture.events.find((event) => event.id === selection.eventId)?.objectIds ?? [];
}

export function isEventRelated(
  // biome-ignore lint/correctness/noUnusedFunctionParameters: ported unchanged from the replay (ADR-027, BW-04-03; docs/intake/preview-evidence-contract.md); callers pass it positionally.
  fixture: InvestigationFixture,
  event: InvestigationEvent,
  selection: WorkspaceSelection,
): boolean {
  if (!selection.objectId && !selection.eventId) return false;
  if (selection.eventId) return selection.eventId === event.id;
  return !!selection.objectId && event.objectIds.includes(selection.objectId);
}
