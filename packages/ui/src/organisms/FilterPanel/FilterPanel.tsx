import type { ColorToken } from "@burn/tokens";
import { type ReactNode, useId, useState } from "react";
import { IconButton } from "../../atoms/IconButton";
import { Slider } from "../../atoms/Slider";
import { ColorGroupRow } from "../../molecules/ColorGroupRow";
import { FilterGroup, type FilterOption } from "../../molecules/FilterGroup";
import { SectionHeader } from "../../molecules/SectionHeader";
import styles from "./FilterPanel.module.css";

export type FilterPanelGroup = {
  id: string;
  title: string;
  options: readonly FilterOption[];
  selected: readonly string[];
};

export type FilterPanelSlider = {
  id: string;
  label: string;
  value: number | [number, number];
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
};

export type FilterPanelColorGroup = {
  query: string;
  token: ColorToken;
  /** Why the query doesn't parse, when it doesn't. */
  error?: string;
};

/** One edit, for the view to apply. Reset is the view's to define: it knows the defaults. */
export type FilterPanelChange =
  | { type: "group"; id: string; selected: string[] }
  | { type: "slider"; id: string; value: number | [number, number] }
  | { type: "color-group-query"; index: number; query: string }
  | { type: "color-group-move"; index: number; direction: "up" | "down" }
  | { type: "color-group-remove"; index: number }
  | { type: "color-group-add" }
  | { type: "reset" };

export type FilterPanelProps = {
  groups: readonly FilterPanelGroup[];
  sliders: readonly FilterPanelSlider[];
  /** Given, the panel shows the colour-group rules and can add one. */
  colorGroups?: readonly FilterPanelColorGroup[];
  onChange: (change: FilterPanelChange) => void;
  className?: string;
};

type SectionId = "values" | "ranges" | "colours";

function Section({
  title,
  count,
  actions,
  collapsed,
  onToggle,
  children,
}: {
  title: string;
  count?: number;
  actions?: ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  return (
    <section className={styles.section}>
      <SectionHeader
        title={title}
        {...(count !== undefined && { count })}
        {...(actions !== undefined && { actions })}
        collapsed={collapsed}
        onToggle={onToggle}
        controls={bodyId}
      />
      <div id={bodyId} className={styles.body} hidden={collapsed}>
        {children}
      </div>
    </section>
  );
}

/** The generic filter stack: value groups, range sliders and colour-group rules, with reset. */
export function FilterPanel({
  groups,
  sliders,
  colorGroups,
  onChange,
  className,
}: FilterPanelProps) {
  const [closed, setClosed] = useState<ReadonlySet<SectionId>>(new Set());
  const toggle = (id: SectionId) => () =>
    setClosed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const empty = groups.length === 0 && sliders.length === 0 && !colorGroups;

  return (
    <div data-testid="filter-panel" className={[styles.root, className].filter(Boolean).join(" ")}>
      <div className={styles.head}>
        <span className={styles.title}>Filters</span>
        {!empty && (
          <IconButton
            icon="refresh"
            label="Reset filters"
            size="sm"
            onClick={() => onChange({ type: "reset" })}
          />
        )}
      </div>
      {empty && <p className={styles.empty}>No filters for this view</p>}
      {groups.length > 0 && (
        <Section title="Values" collapsed={closed.has("values")} onToggle={toggle("values")}>
          {groups.map((group) => (
            <FilterGroup
              key={group.id}
              title={group.title}
              options={group.options}
              selected={group.selected}
              onChange={(selected) => onChange({ type: "group", id: group.id, selected })}
            />
          ))}
        </Section>
      )}
      {sliders.length > 0 && (
        <Section title="Ranges" collapsed={closed.has("ranges")} onToggle={toggle("ranges")}>
          {sliders.map(({ id, ...slider }) => (
            <Slider
              key={id}
              {...slider}
              onChange={(value) => onChange({ type: "slider", id, value })}
            />
          ))}
        </Section>
      )}
      {colorGroups && (
        <Section
          title="Colour groups"
          count={colorGroups.length}
          collapsed={closed.has("colours")}
          onToggle={toggle("colours")}
          actions={
            <IconButton
              icon="plus"
              label="Add colour group"
              size="sm"
              onClick={() => onChange({ type: "color-group-add" })}
            />
          }
        >
          {colorGroups.length === 0 ? (
            <p className={styles.empty}>No colour groups: nodes take their kind's colour</p>
          ) : (
            colorGroups.map((group, index) => (
              <ColorGroupRow
                // Rules are ordered and may repeat a query, so their place is their identity.
                // biome-ignore lint/suspicious/noArrayIndexKey: a rule's place is its identity
                key={index}
                query={group.query}
                token={group.token}
                {...(group.error && { error: group.error })}
                onChange={(query) => onChange({ type: "color-group-query", index, query })}
                onMove={(direction) => onChange({ type: "color-group-move", index, direction })}
                onRemove={() => onChange({ type: "color-group-remove", index })}
              />
            ))
          )}
        </Section>
      )}
    </div>
  );
}
