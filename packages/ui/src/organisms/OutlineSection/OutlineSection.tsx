import { type CSSProperties, useId, useState } from "react";
import { EmptyState } from "../../molecules/EmptyState";
import { ListRow } from "../../molecules/ListRow";
import { SectionHeader } from "../../molecules/SectionHeader";
import styles from "./OutlineSection.module.css";

export type Heading = {
  /** 1 to 6, as in the Markdown. */
  depth: number;
  text: string;
  /** Unique in the file: two headings can say the same. */
  id: string;
};

export type OutlineSectionProps = {
  /** In the file's order. */
  headings: readonly Heading[];
  onJump: (heading: Heading) => void;
  className?: string;
};

/** The headings of the open note, each a step in under the one it belongs to. */
export function OutlineSection({ headings, onJump, className }: OutlineSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  // A note that starts at level 2 starts at the edge all the same.
  const top = Math.min(...headings.map(({ depth }) => depth));

  let body = (
    <ul className={styles.list}>
      {headings.map((heading) => (
        <li
          key={heading.id}
          className={styles.item}
          style={{ "--depth": heading.depth - top } as CSSProperties}
        >
          <ListRow primary={heading.text} onClick={() => onJump(heading)} />
        </li>
      ))}
    </ul>
  );
  if (headings.length === 0) {
    body = <EmptyState icon="info" title="No headings" body="A note's headings show here." />;
  }

  return (
    <section
      data-testid="outline-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title="Outline"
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
