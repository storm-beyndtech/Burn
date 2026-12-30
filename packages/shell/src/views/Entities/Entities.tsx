import type { CaseIndex } from "@burn/case-model";
import { EmptyState, ErrorState, LoadingState, SearchField, SectionHeader, Text } from "@burn/ui";
import { type SelectionStore, selection as sessionSelection, useSelection } from "@burn/viz";
import { Fragment, type KeyboardEvent, useDeferredValue, useMemo, useRef } from "react";
import { useViewState, type ViewStateStore, viewState } from "../../layout/view-state";
import styles from "./Entities.module.css";
import { entitiesIn, having, KINDS, type Listed } from "./list";
import { Missing } from "./Missing";
import { Rows } from "./Rows";

export type EntitiesProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. */
  error?: string | null;
  /** The key what was typed and which kind was chosen are kept under. */
  stateKey: string;
  /** Opens a file of the case at a line: where a missing name is written. */
  onOpenFile: (file: string, line: number) => void;
  /** The selection every view shares; the session's store by default. */
  store?: SelectionStore;
  /** Where the view's own state is kept; the session's by default. */
  memory?: ViewStateStore;
  className?: string;
};

type Kind = keyof Listed;
const WORDS: Record<Kind, string> = {
  wallet: "Wallets",
  token: "Tokens",
  program: "Programs",
  tx: "Transactions",
  missing: "Missing",
};
const ORDER: readonly Kind[] = [...KINDS, "missing"];

/** What the case has on the chain, and what its notes name that it hasn't (BW-09-C25). */
export function Entities({
  index,
  error = null,
  stateKey,
  onOpenFile,
  store = sessionSelection,
  memory = viewState,
  className,
}: EntitiesProps) {
  const listed = useMemo(() => index && entitiesIn(index), [index]);
  const [query, setQuery] = useViewState(`${stateKey}/query`, "", memory);
  const [chosen, setChosen] = useViewState<Kind | "none">(`${stateKey}/kind`, "wallet", memory);
  const asked = useDeferredValue(query.trim());
  const found = useMemo<Listed | null>(
    () =>
      listed && {
        wallet: having(listed.wallet, asked),
        token: having(listed.token, asked),
        program: having(listed.program, asked),
        tx: having(listed.tx, asked),
        missing: having(listed.missing, asked),
      },
    [listed, asked],
  );
  const ids = useSelection((state) => state.selectedIds, store);
  const selected = useMemo(() => new Set(ids), [ids]);
  const field = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  if (error !== null) return <ErrorState title="The case couldn't be read" detail={error} />;
  if (!listed || !found) return <LoadingState rows={8} label="Loading the case" />;
  const kinds = ORDER.filter((kind) => listed[kind].length > 0);
  if (kinds.length === 0)
    return <EmptyState icon="entities" title="No wallets, tokens or transactions in this case." />;
  // Words that only another kind has show that kind, and the one chosen comes back with them gone.
  const has = kinds.filter((kind) => found[kind].length > 0);
  const kept = chosen !== "none" && kinds.includes(chosen) ? chosen : undefined;
  const kind =
    chosen === "none" && asked === "" ? undefined : kept && has.includes(kept) ? kept : has[0];
  const place = `${stateKey}/${kind}/${asked}`;
  const pick = (id: string) => store.getState().select([id]);
  /** The arrows go from the field into the list, and back from its first row. */
  const onKeyDown = (event: KeyboardEvent) => {
    const list = root.current?.querySelector<HTMLElement>('[role="listbox"]');
    const on = document.activeElement;
    if (event.key === "ArrowDown" && on === field.current && list) list.focus();
    else if (event.key === "ArrowUp" && on === list) field.current?.focus();
    else return;
    event.preventDefault();
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of the panel, not a form's fieldset.
    <div
      ref={root}
      role="group"
      aria-label="Entities"
      data-testid="entities"
      className={[styles.root, className].filter(Boolean).join(" ")}
      onKeyDown={onKeyDown}
    >
      <div className={styles.head}>
        <SearchField ref={field} label="Name, address or job" value={query} onChange={setQuery} />
      </div>
      {has.length === 0 && asked !== "" ? (
        <Text as="p" size="sm" tone="muted" role="status" className={styles.none}>
          Nothing in the case is called “{asked}”.
        </Text>
      ) : (
        kinds.map((each) => {
          const open = each === kind;
          return (
            <Fragment key={each}>
              <SectionHeader
                title={WORDS[each]}
                count={found[each].length}
                collapsed={!open}
                onToggle={() => setChosen(open ? "none" : each)}
                className={styles.kind as string}
              />
              {open &&
                (each === "missing" ? (
                  <Missing
                    items={found.missing}
                    selected={selected}
                    onPick={pick}
                    onOpenFile={onOpenFile}
                    placeKey={place}
                    memory={memory}
                  />
                ) : (
                  <Rows
                    key={place}
                    items={found[each]}
                    label={WORDS[each]}
                    selected={selected}
                    onPick={pick}
                    placeKey={place}
                    memory={memory}
                  />
                ))}
            </Fragment>
          );
        })
      )}
    </div>
  );
}
