import { type CaseIndex, type GraphEdgeOf, isReported } from "@burn/case-model";
import { ScrollArea } from "@burn/ui";
import {
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactNode,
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
  /**
   * The wallet whose launches are open, and the launch whose transfers are. With `NOTHING` for the
   * wallet, the launches that share nothing. Null opens the first wallet.
   */
  mark: { wallet: string; launch: string } | null;
  /** The lower half's share of the height, once someone has dragged it. */
  split: number | null;
}

export const defaultCampaignViewState: CampaignViewState = {
  steps: CREW_STEPS,
  aside: {},
  mark: null,
  split: null,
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

/** The most wallets drawn: those that count, then those set aside. The rest are counted in words. */
const COUNTED = 24;
const ASIDE = 8;
/** And before more are asked for: enough to see who leads. */
const FIRST = { counted: 6, aside: 2 };
/** The most launches listed until more are asked for: each looks its transfers up. */
const LISTED = 50;
/** Past this many launches the dots between marks would run together, so only the marks are drawn. */
const DOTTED = 160;
const LAMPORTS = 1_000_000_000n;
/** The least either half can be dragged to, as a share of the height, and a key's step. */
const LEAST = 0.15;
const STEP = 0.05;
/** In place of a wallet: the launches that share nothing. No node has an empty id. */
const NOTHING = "";

/** Why no wallet stands behind a launch, in the words of what the case holds. */
const TRACE: Record<LaunchTrace, string> = {
  funded: "whose funding leads to no other launch",
  "paid-after": "paid only after launch",
  "undated-funds": "with undated funding",
  "no-funds": "with no funding on record",
  "undated-launch": "with no launch time",
  "unknown-creator": "with no creator address",
};

const number = (n: number) => n.toLocaleString("en-US");
const count = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");
const stepWords = (steps: number) => (steps === 1 ? "1 step" : `${steps} steps`);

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

interface Picture {
  columns: readonly Column[];
  drawn: readonly Column[];
  /** The launches no wallet of `columns` stands behind. */
  nothing: readonly CrewLaunch[];
}

function picture(
  projection: CrewProjection,
  state: Pick<CampaignViewState, "steps" | "aside">,
): Picture {
  const columns = columnsWithin(projection, state);
  const linked = new Set(columns.flatMap(({ marks }) => marks.map(({ launch }) => launch)));
  return {
    columns,
    drawn: [
      ...columns.filter(({ aside }) => !aside).slice(0, COUNTED),
      ...columns.filter(({ aside }) => aside).slice(0, ASIDE),
    ],
    nothing: projection.launches.filter(({ id }) => !linked.has(id)),
  };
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

/** What the rows alone would hide: wallets left out, and transfers nobody can check. */
function caveats({ columns, drawn }: Picture, steps: number, reported: number): string {
  const parts: string[] = [];
  if (drawn.length < columns.length)
    // Money reaches everyone in a dense case, so a wallet behind most launches says little there.
    parts.push(
      `${number(columns.length - drawn.length)} other wallets left out${steps > 0 ? ": too many to single one out, try fewer steps" : ""}`,
    );
  if (reported > 0) parts.push(reportedWords(reported));
  return parts.join(" · ");
}

/** How a wallet stands behind its launches. */
function how({ backer, marks, aside }: Column): string {
  if (aside)
    return `${backer.likelyService ? "likely a service" : "set aside"}, pays ${number(backer.pays)}`;
  const steps = marks.map((mark) => mark.steps);
  const least = Math.min(...steps);
  const most = Math.max(...steps);
  if (most === 0) return "launched them itself";
  if (least === most) return `${stepWords(most)} up`;
  return least === 0
    ? `launched some, up to ${stepWords(most)} up`
    : `${least} to ${stepWords(most)} up`;
}

/** Why nothing is shared, within the reach the analyst chose. */
function why({ trace }: CrewLaunch, steps: number): string {
  if (steps === 0 && trace !== "unknown-creator") return "whose creator has no other launch";
  if (trace === "funded" && steps < CREW_STEPS)
    return `with nothing shared within ${stepWords(steps)}`;
  return TRACE[trace];
}

/** Every reason, with how many launches it is true of: the most common first. */
function reasons(launches: readonly CrewLaunch[], steps: number): string {
  const tally = new Map<string, number>();
  for (const launch of launches) {
    const words = why(launch, steps);
    tally.set(words, (tally.get(words) ?? 0) + 1);
  }
  return [...tally]
    .sort((a, b) => b[1] - a[1])
    .map(([words, n]) => `${number(n)} ${words}`)
    .join(" · ");
}

const REACH = Array.from({ length: CREW_STEPS + 1 }, (_, steps) => ({
  steps,
  label: steps === 0 ? "Creators" : String(steps),
  name: steps === 0 ? "Creators only" : `Up to ${stepWords(steps)} upstream`,
}));

/** What a row can do. The same object for the view's life, so a hover re-renders one row, not all. */
interface Actions {
  pick(ids: readonly string[]): void;
  hover(id: string | null): void;
  open(wallet: string, launch?: string): void;
  aside(wallet: string, set: boolean): void;
}

/** What every button that stands for a node shares: the hover, both ways. */
const nodeProps = (id: string, hovered: boolean, actions: Actions) => ({
  type: "button" as const,
  "data-node-id": id,
  "data-hovered": hovered,
  onPointerEnter: () => actions.hover(id),
  onPointerLeave: () => actions.hover(null),
  onFocus: () => actions.hover(id),
  onBlur: () => actions.hover(null),
});

/** A list is one Tab stop, at its open row. Up and Down move between the rows. */
function rove(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  const from = event.target as HTMLElement;
  if (!from.matches("[data-row]")) return;
  event.preventDefault();
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-row]")];
  rows[rows.indexOf(from) + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
}

/** The strip's height, in its own units: its row's, in pixels. */
const HIGH = 24;
/** Half a mark's height for 0, 1, 2 and 3 steps: the nearer the wallet, the taller. */
const HALF = [9, 7, 5, 3];

/**
 * One wallet's launches: a mark for each it stands behind, a dot for each it doesn't, first to
 * last. A picture of the list under it, so a screen reader is given the list and not this.
 */
const Strip = memo(function Strip({
  marks,
  places,
  onOpen,
  onHover,
}: {
  marks: readonly CrewMark[];
  places: ReadonlyMap<string, number>;
  onOpen: (launch: string) => void;
  onHover: (launch: string | null) => void;
}) {
  const total = places.size;
  const [dots, lines] = useMemo(() => {
    const own = new Set<number>();
    let lines = "";
    for (const { launch, steps, reported } of marks) {
      const at = places.get(launch) as number;
      own.add(at);
      const half = HALF[steps] as number;
      const [top, bottom] = [HIGH / 2 - half, HIGH / 2 + half];
      // Broken in the middle when it rests on a transfer with no signature.
      lines += reported
        ? `M${at + 0.5} ${top}V${top + 1}M${at + 0.5} ${bottom - 1}V${bottom}`
        : `M${at + 0.5} ${top}V${bottom}`;
    }
    let dots = "";
    if (total <= DOTTED)
      for (let at = 0; at < total; at++) if (!own.has(at)) dots += `M${at + 0.5} ${HIGH / 2}h0`;
    return [dots, lines];
  }, [marks, places, total]);

  /** The launch whose mark is nearest the pointer. */
  const nearest = ({ clientX, currentTarget }: { clientX: number; currentTarget: Element }) => {
    const box = currentTarget.getBoundingClientRect();
    const at = ((clientX - box.left) / (box.width || 1)) * total - 0.5;
    const far = ({ launch }: CrewMark) => Math.abs((places.get(launch) as number) - at);
    return marks.reduce((best, mark) => (far(mark) < far(best) ? mark : best)).launch;
  };
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      className={styles.strip}
      data-testid="campaign-strip"
      onClick={(event) => onOpen(nearest(event))}
      onPointerMove={(event: PointerEvent) => onHover(nearest(event))}
      onPointerLeave={() => onHover(null)}
    >
      <svg
        viewBox={`0 0 ${total} ${HIGH}`}
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <path className={styles.dots} d={dots} />
        <path className={styles.marks} d={lines} data-many={total > DOTTED} />
      </svg>
    </button>
  );
});

type RowProps = {
  column: Column;
  places: ReadonlyMap<string, number>;
  /** The first of those set aside: a line parts them from the wallets that count. */
  parted: boolean;
  open: boolean;
  selected: boolean;
  hovered: boolean;
  actions: Actions;
};

const Row = memo(function Row({
  column,
  places,
  parted,
  open,
  selected,
  hovered,
  actions,
}: RowProps) {
  const { backer, marks, aside } = column;
  const { id, label } = backer;
  return (
    <tr
      className={styles.row}
      data-testid="campaign-wallet"
      data-open={open}
      data-aside={aside}
      data-parted={parted}
    >
      <th scope="row" className={styles.name}>
        <button
          {...nodeProps(id, hovered, actions)}
          aria-pressed={selected}
          data-row
          tabIndex={open ? 0 : -1}
          aria-current={open}
          className={styles.whole}
          title={label}
          onClick={() => actions.open(id)}
        >
          {label}
        </button>
      </th>
      <td className={styles.tally}>{number(marks.length)}</td>
      <td className={styles.launches}>
        <Strip
          marks={marks}
          places={places}
          onOpen={(launch) => actions.open(id, launch)}
          onHover={actions.hover}
        />
      </td>
      <td className={styles.how} title={backer.rule}>
        {how(column)}
      </td>
      <td className={styles.act}>
        <button
          type="button"
          className={styles.quiet}
          tabIndex={open ? 0 : -1}
          aria-label={aside ? `Count it: ${label}` : `Set aside: ${label}`}
          onClick={() => actions.aside(id, !aside)}
        >
          {aside ? "Count it" : "Set aside"}
        </button>
      </td>
    </tr>
  );
});

/** When something was, short enough for a list: to the minute, or the day alone. */
const shortTime = (time: number, dayOnly: boolean) =>
  new Date(time)
    .toISOString()
    .slice(0, dayOnly ? 10 : 16)
    .replace("T", " ");

/** From a wallet down to the launch: each transfer with its amount and time, then the launch. */
function Chain({
  index,
  from,
  path,
  launch,
  actions,
}: {
  index: CaseIndex;
  from: string;
  path: readonly string[];
  launch: CrewLaunch;
  actions: Actions;
}) {
  const node = (id: string, end?: "start" | "token") => (
    <>
      <span className={styles.dot} data-end={end} />
      <button
        type="button"
        className={styles.node}
        title={index.graph.getNodeAttribute(id, "label")}
        onClick={() => actions.pick([id])}
        onPointerEnter={() => actions.hover(id)}
        onPointerLeave={() => actions.hover(null)}
      >
        {index.graph.getNodeAttribute(id, "label")}
      </button>
    </>
  );
  const edges = path.map((id) => index.graph.getEdgeAttributes(id) as GraphEdgeOf<"funds">);
  return (
    <ol className={styles.chain}>
      {edges.map((edge, at) => {
        const when = whenOf(edge);
        return (
          <li key={path[at]} data-testid="campaign-transfer">
            {node(edge.from, at === 0 ? "start" : undefined)}
            <span className={styles.leg}>
              <span className={styles.paid}>{sol(edge.amount.units)}</span>
              <span className={styles.when}>
                {when && whenText(when.time, !!when.day)}
                {isReported(edge) && (when ? ", no signature" : "no signature")}
              </span>
            </span>
          </li>
        );
      })}
      <li>
        {node(edges.at(-1)?.to ?? from, path.length === 0 ? "start" : undefined)}
        <span className={styles.leg}>
          <span className={styles.paid}>launched</span>
          <span className={styles.when}>
            {launch.time === null ? "no time in the case" : whenText(launch.time, launch.dayOnly)}
          </span>
        </span>
      </li>
      <li>{node(launch.id, "token")}</li>
    </ol>
  );
}

/** One row's launches, and how the open one was paid for. */
function Detail({
  index,
  projection,
  column,
  launches,
  open,
  steps,
  hovered,
  actions,
}: {
  index: CaseIndex;
  projection: CrewProjection;
  /** Null for the launches that share nothing. */
  column: Column | null;
  launches: readonly CrewLaunch[];
  open: CrewLaunch;
  steps: number;
  hovered: string | null;
  actions: Actions;
}) {
  const [all, setAll] = useState(false);
  const wallet = column?.backer.id ?? NOTHING;
  // The open launch is always in the list, though it may be further down.
  const listed = all || launches.indexOf(open) >= LISTED ? launches : launches.slice(0, LISTED);
  const least = useMemo(
    () =>
      new Map(
        listed.map(({ id }) => [id, wallet && projection.reason(wallet, id)?.least] as const),
      ),
    [projection, wallet, listed],
  );
  const reason = useMemo(
    () => (wallet ? projection.reason(wallet, open.id) : null),
    [projection, wallet, open],
  );
  const label = column?.backer.label;
  return (
    <section
      className={styles.detail}
      data-low
      aria-label={label ? `Launches of ${label}` : "Nothing shared"}
    >
      <div className={styles.columns}>
        <ScrollArea className={styles.list}>
          <ul onKeyDown={rove}>
            {listed.map((launch) => {
              const amount = least.get(launch.id);
              return (
                <li key={launch.id}>
                  <button
                    {...nodeProps(launch.id, hovered === launch.id, actions)}
                    data-row
                    aria-current={launch === open}
                    tabIndex={launch === open ? 0 : -1}
                    className={styles.item}
                    data-testid="campaign-launch"
                    onClick={() => actions.open(wallet, launch.id)}
                  >
                    <span className={styles.itemName} title={launch.label}>
                      {launch.label}
                    </span>
                    <span className={styles.date}>
                      {launch.time === null ? "undated" : shortTime(launch.time, launch.dayOnly)}
                    </span>
                    <span className={styles.amount}>
                      {typeof amount === "bigint" ? sol(amount) : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {listed.length < launches.length && (
            <button type="button" className={styles.quiet} onClick={() => setAll(true)}>
              {number(launches.length - listed.length)} more
            </button>
          )}
        </ScrollArea>
        <section className={styles.reason} aria-label="Transfers behind the launch">
          <p className={styles.words}>
            {!label
              ? `${open.label}: a launch ${why(open, steps)}`
              : reason?.path.length === 0
                ? `${label} is the creator of ${open.label}`
                : `${label} is ${stepWords(reason?.path.length ?? 0)} behind ${open.label}`}
            <span className={styles.muted}>
              {reason && reason.least !== null && (
                <>
                  {" · "}derived from {count(reason.path.length, "transfer")}, smallest{" "}
                  {sol(reason.least)}
                </>
              )}
              {reason && reason.reported > 0 && ` · ${reportedWords(reason.reported)}`}
              {open.creatorUnsure && " · the case says creator or fee payer"}
            </span>
          </p>
          <ScrollArea axis="x">
            {reason ? (
              <Chain
                index={index}
                from={wallet}
                path={reason.path}
                launch={open}
                actions={actions}
              />
            ) : (
              open.creators.map((id) => (
                <Chain key={id} index={index} from={id} path={[]} launch={open} actions={actions} />
              ))
            )}
          </ScrollArea>
        </section>
      </div>
    </section>
  );
}

/**
 * Is it the same crew again? One row for each wallet behind more than one launch, with a mark for
 * each of them, first to last; under the rows, the launches of the open one and the transfers that
 * put it behind them (ADR-045). What it shows is derived from transfers. It never says two wallets
 * have the same owner.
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
  const [all, setAll] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const state = given ?? own;
  const { steps, aside, mark, split } = state;
  const selectedIds = useSelection((s) => s.selectedIds, store);
  const hoveredId = useSelection((s) => s.hoveredId, store);

  const projection = useMemo(() => (index && !error ? projectCrew(index) : null), [index, error]);
  const shown = useMemo(
    () => projection && picture(projection, { steps, aside }),
    [projection, steps, aside],
  );
  /** Each launch by its place in time, the undated last. */
  const places = useMemo(
    () => new Map(projection?.launches.map(({ id }, at) => [id, at])),
    [projection],
  );
  const byId = useMemo(
    () => new Map(projection?.launches.map((launch) => [launch.id, launch])),
    [projection],
  );

  const change = (part: Partial<CampaignViewState>) => {
    const next = { ...state, ...part };
    setOwn(next);
    onStateChange?.(next);
  };

  /** The open row: the one picked while the chosen reach still finds it, or the first there is. */
  const column =
    mark?.wallet === NOTHING && shown?.nothing.length
      ? null
      : (shown?.drawn.find(({ backer }) => backer.id === mark?.wallet) ?? shown?.drawn[0] ?? null);
  const openLaunches = useMemo(
    () =>
      column
        ? column.marks.map(({ launch }) => byId.get(launch) as CrewLaunch)
        : (shown?.nothing ?? []),
    [column, byId, shown],
  );
  const openLaunch = openLaunches.find(({ id }) => id === mark?.launch) ?? openLaunches[0];

  const open = (wallet: string, launch?: string) => {
    change({
      mark: {
        wallet,
        launch:
          launch ??
          (wallet === NOTHING
            ? shown?.nothing[0]?.id
            : shown?.drawn.find(({ backer }) => backer.id === wallet)?.marks[0]?.launch) ??
          "",
      },
    });
    // A row is its wallet. A launch is every wallet its money went through.
    if (launch === undefined) return store.getState().select(wallet ? [wallet] : []);
    const path = (wallet && projection?.reason(wallet, launch)?.path) || [];
    const { graph } = index as CaseIndex;
    store
      .getState()
      .select(
        wallet
          ? [wallet, ...path.map((id) => graph.getEdgeAttribute(id, "to") as string)]
          : (byId.get(launch)?.creators ?? []),
      );
  };
  const setAside = (wallet: string, set: boolean) => change({ aside: { ...aside, [wallet]: set } });
  const latest = useRef({ open, setAside });
  latest.current = { open, setAside };
  const actions = useMemo<Actions>(
    () => ({
      pick: (ids) => store.getState().select(ids),
      hover: (id) => {
        if (store.getState().hoveredId !== id) store.getState().hover(id);
      },
      open: (wallet, launch) => latest.current.open(wallet, launch),
      aside: (wallet, set) => latest.current.setAside(wallet, set),
    }),
    [store],
  );

  const resize = (share: number) => change({ split: Math.min(1 - LEAST, Math.max(LEAST, share)) });
  /** The share the lower half has now, dragged or not. */
  const share = () => {
    const box = root.current;
    const low = box?.querySelector<HTMLElement>("[data-low]");
    return split ?? (box && low ? low.offsetHeight / (box.offsetHeight || 1) : 0.5);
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
  else if (!openLaunch) body = <p className={styles.message}>This case has no launch list yet.</p>;
  else {
    const { launches } = projection;
    const chosen = new Set(selectedIds);
    const notes = caveats(shown, steps, projection.reported);
    const undated = launches.filter(({ time }) => time === null).length;
    const counted = shown.drawn.filter((each) => !each.aside);
    const few = [
      ...counted.slice(0, FIRST.counted),
      ...shown.drawn.slice(counted.length, counted.length + FIRST.aside),
    ];
    // The open wallet is always among the rows.
    const rows = all || (column && !few.includes(column)) ? shown.drawn : few;
    const firstAside = rows.findIndex((each) => each.aside);
    body = (
      <>
        <header className={styles.header}>
          <h2 className={styles.heading} aria-live="polite" data-testid="campaign-summary">
            {headline(shown, launches.length)}
          </h2>
          {/* biome-ignore lint/a11y/useSemanticElements: a run of toggles in a header, not a form's fieldset. */}
          <div className={styles.reach} role="group" aria-label="How far upstream to look">
            <span className={styles.reachName} aria-hidden="true">
              Steps upstream
            </span>
            {REACH.map((each) => (
              <button
                key={each.steps}
                type="button"
                className={styles.quiet}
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
                  <th scope="col">Wallet</th>
                  <th scope="col" className={styles.tally}>
                    Launches
                  </th>
                  <th scope="col">
                    {undated === launches.length
                      ? "Each launch, none of them dated"
                      : `Each launch, first to last${undated > 0 ? `, then ${number(undated)} undated` : ""}`}
                  </th>
                  <th scope="col" colSpan={2}>
                    How
                  </th>
                </tr>
              </thead>
              <tbody onKeyDown={rove}>
                {rows.map((each, at) => (
                  <Row
                    key={each.backer.id}
                    column={each}
                    places={places}
                    parted={at === firstAside && at > 0}
                    open={each === column}
                    selected={chosen.has(each.backer.id)}
                    hovered={hoveredId === each.backer.id}
                    actions={actions}
                  />
                ))}
                {shown.nothing.length > 0 && (
                  <tr
                    className={styles.row}
                    data-testid="campaign-nothing"
                    data-open={column === null}
                    data-aside="true"
                    data-parted={firstAside < 0 && rows.length > 0}
                  >
                    <th scope="row" className={styles.name}>
                      <button
                        type="button"
                        data-row
                        tabIndex={column === null ? 0 : -1}
                        aria-current={column === null}
                        className={styles.whole}
                        onClick={() => actions.open(NOTHING)}
                      >
                        Nothing shared
                      </button>
                    </th>
                    <td className={styles.tally}>{number(shown.nothing.length)}</td>
                    <td className={styles.why} colSpan={3}>
                      {reasons(shown.nothing, steps)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {(rows.length < shown.drawn.length || notes) && (
              <p className={styles.notes} data-testid="campaign-notes">
                {rows.length < shown.drawn.length && (
                  <button type="button" className={styles.quiet} onClick={() => setAll(true)}>
                    Show {number(shown.drawn.length - rows.length)} more
                  </button>
                )}
                {notes && <span className={styles.note}>{notes}</span>}
              </p>
            )}
          </div>
        </ScrollArea>
        {/* biome-ignore lint/a11y/useSemanticElements: a divider that is dragged, not a rule in a text. */}
        <div
          role="separator"
          aria-label="Resize"
          aria-orientation="horizontal"
          aria-valuemin={LEAST * 100}
          aria-valuemax={(1 - LEAST) * 100}
          aria-valuenow={Math.round((split ?? 0.5) * 100)}
          tabIndex={0}
          className={styles.divider}
          title="Drag to resize, double-click to reset"
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const box = root.current?.getBoundingClientRect();
            if (box?.height && event.currentTarget.hasPointerCapture(event.pointerId))
              resize((box.bottom - event.clientY) / box.height);
          }}
          onDoubleClick={() => change({ split: null })}
          onKeyDown={(event) => {
            const by = event.key === "ArrowUp" ? STEP : event.key === "ArrowDown" ? -STEP : 0;
            if (by === 0) return;
            event.preventDefault();
            resize(share() + by);
          }}
        />
        <Detail
          key={column?.backer.id ?? NOTHING}
          index={index}
          projection={projection}
          column={column}
          launches={openLaunches}
          open={openLaunch}
          steps={steps}
          hovered={hoveredId}
          actions={actions}
        />
      </>
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a named region of the panel, not a form's fieldset.
    <div
      ref={root}
      role="group"
      aria-label="Campaign"
      aria-busy={status === "loading"}
      className={classes(styles.root, className)}
      data-testid="campaign-view"
      data-state={status}
      data-split={split === null ? undefined : ""}
      style={split === null ? undefined : ({ "--share": `${split * 100}%` } as CSSProperties)}
    >
      {body}
    </div>
  );
}
