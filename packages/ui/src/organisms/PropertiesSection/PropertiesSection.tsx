import { type ReactNode, useId, useState } from "react";
import { EmptyState } from "../../molecules/EmptyState";
import { LoadingState } from "../../molecules/LoadingState";
import { PropertyRow } from "../../molecules/PropertyRow";
import { SectionHeader } from "../../molecules/SectionHeader";
import styles from "./PropertiesSection.module.css";

export type Property = {
  label: string;
  /** Any atom, or text. Nothing at all shows as "none": the case doesn't say. */
  value: ReactNode;
  /** Adds a copy button, which copies this. */
  copyValue?: string;
};

export type PropertiesSectionProps = {
  /** What is selected, or what the properties are of. */
  title: string;
  rows: readonly Property[];
  loading?: boolean;
  className?: string;
};

/** The selected item's properties, one a line. */
export function PropertiesSection({
  title,
  rows,
  loading = false,
  className,
}: PropertiesSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();

  let body = (
    <dl className={styles.list}>
      {rows.map(({ label, value, copyValue }) => (
        <PropertyRow key={label} label={label} {...(copyValue !== undefined && { copyValue })}>
          {value}
        </PropertyRow>
      ))}
    </dl>
  );
  if (loading) body = <LoadingState rows={3} label="Loading properties" />;
  else if (rows.length === 0) {
    body = (
      <EmptyState icon="info" title="No properties" body="The case says nothing about this." />
    );
  }

  return (
    <section
      data-testid="properties-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title={title}
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        controls={bodyId}
      />
      <div id={bodyId} className={styles.body} hidden={collapsed}>
        {body}
      </div>
    </section>
  );
}
