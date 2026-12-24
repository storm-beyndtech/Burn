import { type CaseIndex, type GraphEdgeOf, isReported } from "@burn/case-model";
import { ScrollArea } from "@burn/ui";
import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type Backer,
  CREW_STEPS,
  type CrewLaunch,
  type CrewMark,
  type CrewProjection,
  type LaunchTrace,
  projectCrew,
} from "../../projections/crew";
import { reportedWords } from "../../projections/standing";
import { whenOf, whenText } from "../../projections/when";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "../../store/selection";
import styles from "./CampaignView.module.css";

export interface CampaignViewState {
  /** How many transfers upstream of a creator to look: 0 (the creators alone) to 3. */
  steps: number;
  /** The analyst's word on a wallet, over the likely-service rule: true sets it aside. */
  aside: Readonly<Record<string, boolean>>;
  /** The mark whose transfers are open. */
  mark: { wallet: string; launch: string } | null;
}

export const defaultCampaignViewState: CampaignViewState = {
  steps: CREW_STEPS,
  aside: {},
  mark: null,
};

export type CampaignViewProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the launches. */
  error?: string | null;
  /** The view's own state, kept by its host; the view keeps its own when absent. */
  state?: CampaignViewState;
  onStateChange?: (next: CampaignViewState) => void;
  /** The selection every view shares; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/** The most columns drawn: wallets that count, then those set aside. The rest are counted in words. */
const COUNTED = 24;
const ASIDE = 8;
const LAMPORTS = 1_000_000_000n;

/** Why a launch has no mark, in the words of what the case holds. */
const TRACE: Record<LaunchTrace, string> = {
  funded: "nothing shared",
  "paid-after": "creator paid only after launch",
  "undated-funds": "funding has no dates",
  "no-funds": "no funding on record",
  "undated-launch": "launch time not in the case",
  "unknown-creator": "creator not in the case",
};

const number = (n: number) => n.toLocaleString("en-US");
const count = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

/** Lamports as SOL, cut (never rounded up) to three decimals. */
function sol(units: bigint): string {
  const thousandths = (units * 1000n) / LAMPORTS;
  if (thousandths === 0n) return "under 0.001 SOL";
  const part = String(thousandths % 1000n)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return `${(thousandths / 1000n).toLocaleString("en-US")}${part && `.${part}`} SOL`;
}

/** A wallet behind more than one launch, within the reach the analyst chose. */
interface Column {
  backer: Backer;
  marks: readonly CrewMark[];
  aside: boolean;
}

/** The wallets behind two launches or more within `steps`: those that count, then those set aside. */
function columnsWithin(
  { backers }: CrewProjection,
  { steps, aside }: Pick<CampaignViewState, "steps" | "aside">,
): Column[] {
  const far = (marks: readonly CrewMark[]) => marks.reduce((sum, mark) => sum + mark.steps, 0);
  return backers
    .map((backer) => ({
      backer,
      marks: backer.marks.filter((mark) => mark.steps <= steps),
      aside: aside[backer.id] ?? backer.likelyService,
    }))
    .filter(({ marks }) => marks.length > 1)
    .map((column) => ({ column, far: far(column.marks) }))
    .sort(
      (a, b) =>
        Number(a.column.aside) - Number(b.column.aside) ||
        b.column.marks.length - a.column.marks.length ||
        a.far - b.far ||
        (a.column.backer.id < b.column.backer.id ? -1 : 1),
    )
    .map(({ column }) => column);
}

/** A drawn column, with the rows its line runs between. */
interface Drawn extends Column {
  first: number;
  last: number;
}

interface Picture {
  columns: readonly Column[];
  drawn: readonly Drawn[];
  /** Per launch, each drawn wallet's mark. */
  cells: ReadonlyMap<string, ReadonlyMap<string, CrewMark>>;
  /** Per launch, the nearest link that counts, or failing that one set aside. */
  links: ReadonlyMap<string, Link>;
}

type Link = { label: string; steps: number; aside: boolean; reported: boolean };

function picture(projection: CrewProjection, state: CampaignViewState): Picture {
  const columns = columnsWithin(projection, state);
  const rows = new Map(projection.launches.map(({ id }, at) => [id, at]));
  const links = new Map<string, Link>();
  for (const { backer, marks, aside } of columns)
    for (const { launch, steps, reported } of marks)
      if (!links.has(launch)) links.set(launch, { label: backer.label, steps, aside, reported });
  const drawn = [
    ...columns.filter(({ aside }) => !aside).slice(0, COUNTED),
    ...columns.filter(({ aside }) => aside).slice(0, ASIDE),
  ].map((column) => {
    // Marks are in launch order, as the rows are.
    const row = (mark: CrewMark | undefined) => (mark && rows.get(mark.launch)) ?? -1;
    return { ...column, first: row(column.marks[0]), last: row(column.marks.at(-1)) };
  });
  const cells = new Map<string, Map<string, CrewMark>>();
  for (const { backer, marks } of drawn)
    for (const mark of marks) {
      const row = cells.get(mark.launch) ?? new Map<string, CrewMark>();
      cells.set(mark.launch, row.set(backer.id, mark));
    }
  return { columns, drawn, cells, links };
}

/** The wallets behind the most launches: more than one when they are level. */
function leaders({ columns }: Picture): readonly Column[] {
  const most = columns.find(({ aside }) => !aside)?.marks.length;
  return columns.filter(({ aside, marks }) => !aside && marks.length === most);
}

/** The answer in a sentence. It counts what the case shows, and never says who owns a wallet. */
function headline(shown: Picture, launches: number): string {
  const all = count(launches, "launch", "launches");
  const [top, ...level] = leaders(shown);
  if (!top) return `No wallet that counts stands behind more than one of ${all}`;
  const behind = `${number(top.marks.length)} of ${all}`;
  return level.length === 0
    ? `${top.backer.label} stands behind ${behind}`
    : `${number(level.length + 1)} wallets each stand behind ${behind}`;
}

/** What else there is: the other wallets, those set aside, and any the view leaves out. */
function rest(shown: Picture, steps: number): string {
  const { columns, drawn } = shown;
  const counted = columns.filter(({ aside }) => !aside).length;
  const others = counted - leaders(shown).length;
  const aside = columns.length - counted;
  const parts: string[] = [];
  if (others > 0) parts.push(`${count(others, "other wallet")} behind more than one`);
  if (aside > 0) parts.push(`${number(aside)} set aside`);
  if (drawn.length < columns.length) {
    parts.push(`showing ${number(drawn.length)} of ${number(columns.length)}`);
    // Money reaches everyone in a dense case, so a wallet behind most launches says little there.
    if (steps > 0) parts.push("too many to single one out: try fewer steps");
  }
  return parts.join(" · ");
}

const stepWords = (steps: number) => (steps === 1 ? "1 step" : `${steps} steps`);
const REACH = Array.from({ length: CREW_STEPS + 1 }, (_, steps) => ({
  steps,
  label: steps === 0 ? "Creators" : String(steps),
  name: steps === 0 ? "Creators only" : `Up to ${stepWords(steps)} upstream`,
}));

/** What a row can do. The same object for the view's life, so a hover re-renders one row, not all. */
interface Actions {
  pick(ids: readonly string[]): void;
  hover(id: string | null): void;
  mark(wallet: string, launch: string): void;
  focus(wallet: string, launch: string): void;
}

/** What every button that stands for a node shares: the selection and the hover. */
const nodeProps = (id: string, selected: boolean, hovered: boolean, actions: Actions) => ({
  type: "button" as const,
  "data-node-id": id,
  "aria-pressed": selected,
  "data-hovered": hovered,
  onClick: () => actions.pick([id]),
  onPointerEnter: () => actions.hover(id),
  onPointerLeave: () => actions.hover(null),
  onFocus: () => actions.hover(id),
  onBlur: () => actions.hover(null),
});

type RowProps = {
  launch: CrewLaunch;
  at: number;
  /** Each creator's label, in the launch's order. */
  creators: readonly string[];
  drawn: readonly Drawn[];
  cells: ReadonlyMap<string, CrewMark> | undefined;
  link: string;
  linked: boolean;
  /** This row's selected nodes, joined, so the row only changes when they do. */
  selected: string;
  hovered: string | null;
  /** The wallet whose mark is open in this row, and the one the Tab key lands on. */
  open: string | null;
  stop: string | null;
  actions: Actions;
};

const Row = memo(function Row({
  launch,
  at,
  creators,
  drawn,
  cells,
  link,
  linked,
  selected,
  hovered,
  open,
  stop,
  actions,
}: RowProps) {
  const picked = selected.split(" ");
  return (
    <tr data-testid="campaign-row" data-launch={launch.id}>
      <th scope="row" className={styles.launch}>
        <span className={styles.lead}>
          <button
            {...nodeProps(launch.id, picked.includes(launch.id), hovered === launch.id, actions)}
            className={styles.node}
            title={launch.label}
          >
            {launch.label}
          </button>
          {launch.time === null ? (
            <span className={styles.date}>undated</span>
          ) : (
            <time
              className={styles.date}
              dateTime={new Date(launch.time).toISOString()}
              title={whenText(launch.time, launch.dayOnly)}
            >
              {new Date(launch.time).toISOString().slice(0, 10)}
            </time>
          )}
        </span>
      </th>
      {drawn.map(({ backer, aside, first, last }, column) => {
        const mark = cells?.get(backer.id);
        const steps = mark?.steps;
        const line =
          at < first || at > last || first === last
            ? undefined
            : at === first
              ? "start"
              : at === last
                ? "end"
                : "through";
        return (
          <td key={backer.id} className={styles.cell} data-line={line} data-aside={aside}>
            {steps !== undefined && (
              <button
                type="button"
                className={styles.mark}
                data-mark
                data-reported={mark?.reported}
                data-column={column}
                aria-pressed={open === backer.id}
                aria-label={
                  steps === 0
                    ? `${backer.label}, 0 steps: the creator of ${launch.label}`
                    : `${backer.label}, ${stepWords(steps)} behind ${launch.label}${mark?.reported ? ", by a transfer with no signature" : ""}`
                }
                tabIndex={stop === backer.id ? 0 : -1}
                onFocus={() => actions.focus(backer.id, launch.id)}
                onClick={() => actions.mark(backer.id, launch.id)}
              >
                {steps}
              </button>
            )}
          </td>
        );
      })}
      <td className={styles.creator}>
        <span className={styles.lead}>
          {launch.creators.map((id, each) => (
            <button
              key={id}
              {...nodeProps(id, picked.includes(id), hovered === id, actions)}
              className={styles.node}
              title={creators[each]}
            >
              {creators[each]}
            </button>
          ))}
          {launch.creatorUnsure && <span className={styles.aside}>or fee payer</span>}
        </span>
      </td>
      <td className={styles.link} data-linked={linked}>
        {link}
      </td>
    </tr>
  );
});

/** From the wallet that paid down to the creator: each transfer, with its amount and time. */
function Reason({
  index,
  projection,
  mark,
  launch,
  onClose,
  actions,
}: {
  index: CaseIndex;
  projection: CrewProjection;
  mark: { wallet: string; launch: string };
  launch: CrewLaunch;
  onClose: () => void;
  actions: Actions;
}) {
  const reason = useMemo(
    () => projection.reason(mark.wallet, mark.launch),
    [projection, mark.wallet, mark.launch],
  );
  if (!reason) return null;
  const label = (id: string) => index.graph.getNodeAttribute(id, "label");
  const wallet = (id: string) => (
    <button
      type="button"
      className={styles.node}
      onClick={() => actions.pick([id])}
      onPointerEnter={() => actions.hover(id)}
      onPointerLeave={() => actions.hover(null)}
      title={label(id)}
    >
      {label(id)}
    </button>
  );
  return (
    <section className={styles.reason} aria-label="Transfers behind the mark">
      <header className={styles.reasonHead}>
        <p className={styles.words}>
          {reason.path.length === 0
            ? `${label(mark.wallet)} is the creator of ${launch.label}`
            : `${label(mark.wallet)} is ${stepWords(reason.path.length)} behind ${launch.label}`}
          <span className={styles.aside}>
            {reason.least === null
              ? " · no transfers needed"
              : ` · derived from ${count(reason.path.length, "transfer")}, smallest ${sol(reason.least)}`}
            {reason.reported > 0 && ` · ${reportedWords(reason.reported)}`}
          </span>
        </p>
        <button type="button" className={styles.control} onClick={onClose}>
          Close
        </button>
      </header>
      <ol className={styles.path}>
        <li>{wallet(mark.wallet)}</li>
        {reason.path.map((id) => {
          const edge = index.graph.getEdgeAttributes(id) as GraphEdgeOf<"funds">;
          const when = whenOf(edge);
          return (
            <li key={id} data-testid="campaign-transfer">
              <span className={styles.aside}>
                paid {sol(edge.amount.units)}
                {when && ` ${when.day ? "on" : "at"} ${whenText(when.time, !!when.day)}`}
                {isReported(edge) && ", no signature,"} to
              </span>
              {wallet(edge.to)}
            </li>
          );
        })}
        <li>
          <span className={styles.aside}>launched</span>
          {wallet(launch.id)}
          {launch.time !== null && (
            <span className={styles.aside}>
              {launch.dayOnly ? "on" : "at"} {whenText(launch.time, launch.dayOnly)}
            </span>
          )}
        </li>
      </ol>
    </section>
  );
}

/**
 * Is it the same crew again? Launches are rows, in time; the wallets behind more than one of them
 * are columns; a mark says how many transfers upstream of the creator the wallet is (ADR-045).
 * What it shows is derived from transfers. It never says two wallets have the same owner.
 */
export function CampaignView({
  index,
  error = null,
  state: given,
  onStateChange,
  store = sessionSelection,
  className,
}: CampaignViewProps) {
  const [own, setOwn] = useState(defaultCampaignViewState);
  const state = given ?? own;
  const { steps, aside, mark } = state;
  const selectedIds = useSelection((s) => s.selectedIds, store);
  const hoveredId = useSelection((s) => s.hoveredId, store);

  const projection = useMemo(() => (index && !error ? projectCrew(index) : null), [index, error]);
  const shown = useMemo(
    () => projection && picture(projection, { steps, aside, mark: null }),
    [projection, steps, aside],
  );

  const change = (part: Partial<CampaignViewState>) => {
    const next = { ...state, ...part };
    setOwn(next);
    onStateChange?.(next);
  };

  /** The mark is open only while it is one of those the chosen reach finds. */
  const openMark =
    mark &&
    shown?.columns.some(
      ({ backer, marks }) =>
        backer.id === mark.wallet && marks.some(({ launch }) => launch === mark.launch),
    )
      ? mark
      : null;

  const pickMark = (wallet: string, launch: string) => {
    if (openMark?.wallet === wallet && openMark.launch === launch) return change({ mark: null });
    change({ mark: { wallet, launch } });
    const path = projection?.reason(wallet, launch)?.path ?? [];
    store
      .getState()
      .select([
        wallet,
        ...path.map((id) => (index as CaseIndex).graph.getEdgeAttribute(id, "to") as string),
      ]);
  };
  const latest = useRef(pickMark);
  latest.current = pickMark;

  const [focused, setFocused] = useState<{ wallet: string; launch: string } | null>(null);
  const focus = useCallback(
    (wallet: string, launch: string) =>
      setFocused((was) =>
        was?.wallet === wallet && was.launch === launch ? was : { wallet, launch },
      ),
    [],
  );
  const actions = useMemo<Actions>(
    () => ({
      pick: (ids) => store.getState().select(ids),
      hover: (id) => store.getState().hover(id),
      mark: (wallet, launch) => latest.current(wallet, launch),
      focus,
    }),
    [store, focus],
  );

  /** The one mark the Tab key lands on: the last focused, or the first there is. */
  const stop = useMemo(() => {
    if (!projection || !shown) return null;
    if (focused && shown.cells.get(focused.launch)?.has(focused.wallet)) return focused;
    for (const { id } of projection.launches) {
      const row = shown.cells.get(id);
      const first = row && shown.drawn.find(({ backer }) => row.has(backer.id));
      if (first) return { wallet: first.backer.id, launch: id };
    }
    return null;
  }, [projection, shown, focused]);

  /** The arrow keys move between marks: along a launch, or down a wallet's line. */
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const from = event.target as HTMLElement;
    if (!from.matches("[data-mark]")) return;
    const along = event.key === "ArrowLeft" || event.key === "ArrowRight";
    if (!along && event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const marks = [
      ...((along ? from.closest("tr") : event.currentTarget)?.querySelectorAll<HTMLElement>(
        along ? "[data-mark]" : `[data-column="${from.dataset.column}"]`,
      ) ?? []),
    ];
    const by = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
    marks[marks.indexOf(from) + by]?.focus();
  };

  const status = error
    ? "error"
    : !projection
      ? "loading"
      : projection.launches.length === 0
        ? "empty"
        : "default";
  let body: ReactNode;
  if (error)
    body = (
      <p className={styles.message} role="alert">
        {error}
      </p>
    );
  else if (!index || !projection || !shown)
    body = <p className={styles.message}>Loading the case…</p>;
  else if (projection.launches.length === 0)
    body = <p className={styles.message}>This case has no launch list yet.</p>;
  else {
    const { launches } = projection;
    const chosen = new Set(selectedIds);
    const openLaunch = openMark && launches.find(({ id }) => id === openMark.launch);
    const more = rest(shown, steps);
    body = (
      <>
        <header className={styles.header}>
          <p className={styles.words} aria-live="polite" data-testid="campaign-summary">
            {headline(shown, launches.length)}
            {more && <span className={styles.aside}> · {more}</span>}
            {projection.reported > 0 && (
              <span className={styles.aside}> · {reportedWords(projection.reported)}</span>
            )}
          </p>
          {/* biome-ignore lint/a11y/useSemanticElements: a run of toggles in a header, not a form's fieldset. */}
          <div className={styles.reach} role="group" aria-label="How far upstream to look">
            <span className={styles.aside} aria-hidden="true">
              Steps upstream
            </span>
            {REACH.map((each) => (
              <button
                key={each.steps}
                type="button"
                className={styles.control}
                aria-pressed={steps === each.steps}
                aria-label={each.name}
                onClick={() => steps !== each.steps && change({ steps: each.steps })}
              >
                {each.label}
              </button>
            ))}
          </div>
        </header>
        <ScrollArea axis="both" className={styles.scroll}>
          <div className={styles.sheet}>
            <table className={styles.table} data-testid="campaign-table">
              <thead>
                <tr>
                  <th scope="col" className={classes(styles.launch, styles.title)}>
                    Launch, by day (UTC)
                  </th>
                  {shown.drawn.map(({ backer, marks, aside: set }) => (
                    <th
                      key={backer.id}
                      scope="col"
                      className={styles.wallet}
                      data-aside={set}
                      data-testid="campaign-wallet"
                    >
                      <span className={styles.stack}>
                        <button
                          {...nodeProps(
                            backer.id,
                            chosen.has(backer.id),
                            hoveredId === backer.id,
                            actions,
                          )}
                          className={styles.node}
                          title={backer.label}
                        >
                          {backer.label}
                        </button>
                        <span className={styles.tally}>
                          {number(marks.length)} of {number(launches.length)}
                        </span>
                        <span className={styles.aside} title={backer.rule}>
                          {backer.likelyService ? "likely service, " : ""}pays {number(backer.pays)}
                        </span>
                        <button
                          type="button"
                          className={styles.control}
                          aria-label={
                            set ? `Count it: ${backer.label}` : `Set aside: ${backer.label}`
                          }
                          onClick={() => change({ aside: { ...aside, [backer.id]: !set } })}
                        >
                          {set ? "Count it" : "Set aside"}
                        </button>
                      </span>
                    </th>
                  ))}
                  <th scope="col" className={classes(styles.creator, styles.title)}>
                    Creator
                  </th>
                  <th scope="col" className={classes(styles.link, styles.title)}>
                    What links it
                  </th>
                </tr>
              </thead>
              <tbody onKeyDown={move}>
                {launches.map((launch, at) => {
                  const own = [launch.id, ...launch.creators];
                  const link = shown.links.get(launch.id);
                  const words = link
                    ? `${link.steps === 0 ? "launched by" : `${stepWords(link.steps)} to`} ${link.label}${link.reported ? ", reported" : ""}${link.aside ? ", set aside" : ""}`
                    : steps === 0 && launch.trace !== "unknown-creator"
                      ? "creator of no other launch"
                      : launch.trace === "funded" && steps < CREW_STEPS
                        ? `${TRACE.funded} within ${stepWords(steps)}`
                        : TRACE[launch.trace];
                  return (
                    <Row
                      key={launch.id}
                      launch={launch}
                      at={at}
                      creators={labelsOf(index, launch)}
                      drawn={shown.drawn}
                      cells={shown.cells.get(launch.id)}
                      link={words}
                      linked={link !== undefined && !link.aside}
                      selected={own.filter((id) => chosen.has(id)).join(" ")}
                      hovered={hoveredId !== null && own.includes(hoveredId) ? hoveredId : null}
                      open={openMark?.launch === launch.id ? openMark.wallet : null}
                      stop={stop?.launch === launch.id ? stop.wallet : null}
                      actions={actions}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </ScrollArea>
        {openMark && openLaunch ? (
          <Reason
            index={index}
            projection={projection}
            mark={openMark}
            launch={openLaunch}
            onClose={() => change({ mark: null })}
            actions={actions}
          />
        ) : (
          shown.drawn.length > 0 && (
            <p className={styles.hint}>Pick a mark to see the transfers behind it.</p>
          )
        )}
      </>
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a named region of the panel, not a form's fieldset.
    <div
      role="group"
      aria-label="Campaign"
      aria-busy={status === "loading"}
      className={classes(styles.root, className)}
      data-testid="campaign-view"
      data-state={status}
    >
      {body}
    </div>
  );
}

/** A launch's creators by name, the same array each time, so its row can stay as it is. */
const creatorLabels = new WeakMap<CrewLaunch, readonly string[]>();
function labelsOf(index: CaseIndex, launch: CrewLaunch): readonly string[] {
  let labels = creatorLabels.get(launch);
  if (!labels) {
    labels = launch.creators.map((id) => index.graph.getNodeAttribute(id, "label"));
    creatorLabels.set(launch, labels);
  }
  return labels;
}
