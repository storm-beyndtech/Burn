import { useId, useState } from "react";
import { EmptyState } from "../../molecules/EmptyState";
import { ListRow } from "../../molecules/ListRow";
import { LoadingState } from "../../molecules/LoadingState";
import { SectionHeader } from "../../molecules/SectionHeader";
import styles from "./BacklinksSection.module.css";

export type Backlink = {
  /** The note or entity that links here, as the case names it. */
  from: string;
  /** The words around the link; empty when it stands alone. */
  context: string;
};

export type BacklinksSectionProps = {
  /** In reading order. A note that links twice is there twice. */
  links: readonly Backlink[];
  onOpen: (link: Backlink) => void;
  loading?: boolean;
  className?: string;
};

/** Where else the case mentions the selection, each with the words around it. */
export function BacklinksSection({
  links,
  onOpen,
  loading = false,
  className,
}: BacklinksSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();

  let body = (
    <ul className={styles.list}>
      {links.map((link, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: one note can link here twice
        <li key={index}>
          <ListRow
            primary={link.from}
            {...(link.context !== "" && { secondary: link.context, title: link.context })}
            onClick={() => onOpen(link)}
          />
        </li>
      ))}
    </ul>
  );
  if (loading) body = <LoadingState rows={3} label="Loading backlinks" />;
  else if (links.length === 0) {
    body = <EmptyState icon="graph" title="No backlinks" body="Nothing in the case links here." />;
  }

  return (
    <section
      data-testid="backlinks-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title="Backlinks"
        {...(!loading && { count: links.length })}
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
