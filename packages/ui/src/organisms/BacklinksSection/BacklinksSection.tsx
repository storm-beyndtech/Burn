import { useId, useState } from "react";
import { Button } from "../../atoms/Button";
import { ListRow } from "../../molecules/ListRow";
import { LoadingState } from "../../molecules/LoadingState";
import { SectionHeader } from "../../molecules/SectionHeader";
import { useCapped } from "../useCapped";
import styles from "./BacklinksSection.module.css";

export type Backlink = {
  /** The note or entity that links here, as the case names it. */
  from: string;
  /** The words around the link; empty when it stands alone. */
  context: string;
  /** Where in it, when there are no words to show: `line 21`. It ends the row. */
  at?: string;
  /** All of that in words, for the row's title. */
  title?: string;
};

export type BacklinksSectionProps = {
  /** In reading order. A note that links twice is there twice. */
  links: readonly Backlink[];
  onOpen: (link: Backlink) => void;
  loading?: boolean;
  title?: string;
  className?: string;
};

const CAP = 5;

/** Where else the case mentions the selection, each with the words around it. Nowhere, nothing drawn. */
export function BacklinksSection({
  links,
  onOpen,
  loading = false,
  title = "Backlinks",
  className,
}: BacklinksSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();

  const { shown, left, next, more } = useCapped(links, CAP);
  if (!loading && links.length === 0) return null;

  let body = (
    <>
      <ul className={styles.list}>
        {shown.map((link, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: one note can link here twice
          <li key={index}>
            <ListRow
              primary={link.from}
              {...(link.context !== "" && { secondary: link.context, title: link.context })}
              {...(link.at !== undefined && { meta: link.at })}
              {...(link.title !== undefined && { title: link.title })}
              onClick={() => onOpen(link)}
            />
          </li>
        ))}
      </ul>
      {left > 0 && (
        <Button variant="ghost" onClick={more} className={styles.more as string}>
          {`Show ${next} more`}
        </Button>
      )}
    </>
  );
  if (loading) body = <LoadingState rows={3} label="Loading backlinks" />;

  return (
    <section
      data-testid="backlinks-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title={title}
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
