// biome-ignore-all lint/style/noNonNullAssertion: ported unchanged from the replay (ADR-027, BW-04-03; docs/intake/preview-evidence-contract.md), with the assertions the strict compiler options need.
import { describe, expect, it } from "vitest";
import {
  type InvestigationFixture,
  initialWorkspaceSelection,
  isEventRelated,
  reduceWorkspaceSelection,
  selectedEvidenceIds,
  selectedObjectIds,
} from "../src/model/workspace-model";
import presentation from "./fixtures/presentation-case.json";

const fixture = presentation as InvestigationFixture;

describe("V2 investigation selection", () => {
  it("selecting an object clears prior event focus", () => {
    const fromEvent = reduceWorkspaceSelection(initialWorkspaceSelection, {
      type: "select-event",
      id: "mint",
    });
    expect(reduceWorkspaceSelection(fromEvent, { type: "select-object", id: "deployer" })).toEqual({
      objectId: "deployer",
      eventId: null,
    });
  });
  it("selecting an event updates graph focus and evidence", () => {
    const selection = reduceWorkspaceSelection(initialWorkspaceSelection, {
      type: "select-event",
      id: "funding-complete",
    });
    expect(selectedObjectIds(fixture, selection)).toEqual([
      "funding-window",
      "deployer",
      "seed-distribution",
    ]);
    expect(selectedEvidenceIds(fixture, selection)).toEqual(["scope", "seed"]);
    expect(isEventRelated(fixture, fixture.events[1]!, selection)).toBe(true);
    expect(isEventRelated(fixture, fixture.events[0]!, selection)).toBe(false);
  });
  it("selecting an object finds incident relation evidence once", () => {
    const selection = reduceWorkspaceSelection(initialWorkspaceSelection, {
      type: "select-object",
      id: "seed-distribution",
    });
    expect(selectedEvidenceIds(fixture, selection)).toEqual(["seed", "scope"]);
    expect(isEventRelated(fixture, fixture.events[1]!, selection)).toBe(true);
  });
  it("clearing selection resets all synchronized views", () => {
    const selected = reduceWorkspaceSelection(initialWorkspaceSelection, {
      type: "select-object",
      id: "deployer",
    });
    expect(reduceWorkspaceSelection(selected, { type: "clear-selection" })).toEqual(
      initialWorkspaceSelection,
    );
  });
  it("never silently invents evidence for an unknown focus", () => {
    expect(selectedEvidenceIds(fixture, { objectId: "unknown", eventId: null })).toEqual([]);
  });
});
