import { type ReactNode, useId, useState } from "react";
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
  /** Left out, the facts stand without a heading: they are the pane's own. */
  title?: string;
  rows: readonly Property[];
  loading?: boolean;
  className?: string;
};

/** The selected item's properties, one a line. None, nothing drawn. */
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
  else if (rows.length === 0) return null;

  return (
    <section
      data-testid="properties-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      {title !== undefined && (
        <SectionHeader
          title={title}
          collapsed={collapsed}
          onToggle={() => setCollapsed(!collapsed)}
          controls={bodyId}
        />
      )}
      <div id={bodyId} className={styles.body} hidden={collapsed}>
        {body}
      </div>
    </section>
  );
}
