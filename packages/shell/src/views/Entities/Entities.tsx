import type { CaseIndex } from "@burn/case-model";
import type { IconName } from "@burn/icons";
import { EmptyState, ErrorState, Icon, LoadingState, SearchField, Text } from "@burn/ui";
import { type SelectionStore, selection as sessionSelection, useSelection } from "@burn/viz";
import { type KeyboardEvent, useDeferredValue, useMemo, useRef } from "react";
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
const SHOWN: Record<Kind, { icon: IconName; words: string }> = {
  wallet: { icon: "wallet", words: "Wallets" },
  token: { icon: "token", words: "Tokens" },
  program: { icon: "program", words: "Programs" },
  tx: { icon: "transaction", words: "Transactions" },
  missing: { icon: "warning", words: "Missing" },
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
  const [chosen, setChosen] = useViewState<Kind>(`${stateKey}/kind`, "wallet", memory);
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
  const kind = has.includes(chosen)
    ? chosen
    : (has[0] ?? (kinds.includes(chosen) ? chosen : kinds[0]));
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
        {/* biome-ignore lint/a11y/useSemanticElements: buttons that choose what is listed. */}
        <div role="group" aria-label="Kind" className={styles.kinds}>
          {kinds.map((each) => {
            const { icon, words } = SHOWN[each];
            const count = found[each].length.toLocaleString("en-US");
            return (
              <button
                key={each}
                type="button"
                className={styles.kind}
                aria-pressed={each === kind}
                aria-label={`${words}, ${count}`}
                title={words}
                onClick={() => setChosen(each)}
              >
                <Icon name={icon} size="sm" />
                {count}
              </button>
            );
          })}
        </div>
      </div>
      {has.length === 0 || kind === undefined ? (
        <Text as="p" size="sm" tone="muted" role="status" className={styles.none}>
          Nothing in the case is called “{asked}”.
        </Text>
      ) : kind === "missing" ? (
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
          items={found[kind]}
          label={SHOWN[kind].words}
          selected={selected}
          onPick={pick}
          placeKey={place}
          memory={memory}
        />
      )}
    </div>
  );
}
