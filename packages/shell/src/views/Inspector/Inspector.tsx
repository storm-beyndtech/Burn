import { type CaseIndex, CHAIN_NAME, createQueryApi, unitsAt } from "@burn/case-model";
import {
  Address,
  BacklinksSection,
  Button,
  ClaimsSection,
  Confidence,
  ErrorState,
  EvidenceTag,
  type FlowFigure,
  type FlowParty,
  FlowSection,
  type Heading,
  LoadingState,
  MiddleTruncate,
  Mono,
  OutlineSection,
  PropertiesSection,
  type Property,
  ReceiptsSection,
  ScrollArea,
  SubjectHeader,
  tokenVar,
} from "@burn/ui";
import {
  JOB_KEY,
  JOB_LABEL,
  type JobKind,
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
  type When,
  whenText,
} from "@burn/viz";
import { type CSSProperties, type KeyboardEvent, type ReactNode, useMemo } from "react";
import styles from "./Inspector.module.css";
import { type Inspected, type InspectedLink, inspect, KIND, named } from "./inspect";
import { type Flow, keyOf, nameOf, type Party } from "./money";

export type InspectorProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the sections. */
  error?: string | null;
  /** The headings of the note in the tab in front. Left out when no note is open. */
  headings?: readonly Heading[];
  onJump?: (heading: Heading) => void;
  /** Opens a file of the case at a line. Without it the pane only says where things are written. */
  onOpenFile?: (file: string, line?: number) => void;
  /** The selection every view shares; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/** A case that gives only the day gets only the day: no time it doesn't state. */
const whenWords = ({ time, day }: When) => whenText(time, day !== undefined);
const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string) => `${count(n)} ${word}${n === 1 ? "" : "s"}`;

const JOB_TOKEN = new Map(JOB_KEY.map(({ kind, token }) => [kind, token]));
const jobToken = (kind: JobKind) => JOB_TOKEN.get(kind) ?? "mapNode";

const rowOf = ({ node, name, address, job, total, transfers }: Party): FlowParty => ({
  id: node,
  name,
  address,
  total,
  transfers,
  ...(job && { job: { label: JOB_LABEL[job.kind], token: jobToken(job.kind) } }),
});

/** What a figure is made of. What it leaves out is said, never folded in. */
function madeOf({ transfers, others, uncertain }: Flow) {
  const moved = plural(transfers, "transfer");
  const parts = [others > 0 ? `${moved} in ${count(others + 1)} assets` : moved];
  if (uncertain > 0) parts.push(`${count(uncertain)} not certain, left out`);
  return parts.join(", ");
}

/** The two sides of the money, each against the larger when they are in the same asset. */
function figuresOf({ node, money }: Inspected): FlowFigure[] {
  if (!money) return [];
  if (node.kind === "tx") {
    const { total } = money.in;
    if (money.in.transfers === 0) return [];
    const detail = plural(money.in.transfers, "transfer");
    return [{ label: "Moved", flow: "through", total, detail, share: null }];
  }
  const sides = [
    ["Received", "in", money.in],
    ["Sent", "out", money.out],
  ] as const;
  const units = sides.map(([, , { total }]) => total);
  const [first, second] = units;
  // Two assets, or a side nobody can add up, are not a comparison: no bars.
  const same = first && second && first.symbol === second.symbol;
  const sizeOf = (total: FlowFigure["total"]) => (total ? Number(unitsAt(total)) : 0);
  const most = same ? Math.max(sizeOf(first), sizeOf(second)) : 0;
  return sides.flatMap(([label, flow, side]) =>
    side.transfers === 0
      ? []
      : [
          {
            label,
            flow,
            total: side.total,
            detail: madeOf(side),
            share: most > 0 ? sizeOf(side.total) / most : null,
          },
        ],
  );
}

/** What else the case states about it. Only what it states: a gap in the case isn't a row. */
function factsOf(
  { node, seen, money }: Inspected,
  onOpenFile: InspectorProps["onOpenFile"],
): Property[] {
  const rows: Property[] = [];
  const row = (label: string, value: ReactNode) => rows.push({ label, value });
  if ("address" in node && !nameOf(node).address)
    row("Address", <Address kind={node.kind} value={node.address} />);
  // The case's own word for it, which isn't something Burn found (ADR-046).
  if (node.kind === "wallet" && node.part !== undefined) row("The case calls it", node.part);
  if (node.kind === "note" && node.statement) {
    const { by, time } = node.statement;
    if (by !== null) row("Said by", by);
    if (time !== null) row("Said at", <Mono size="sm">{whenText(Date.parse(time), false)}</Mono>);
  }
  if (seen) {
    const [first, last] = [whenWords(seen.first), whenWords(seen.last)];
    if (first === last) row("Seen", <Mono size="sm">{first}</Mono>);
    else {
      row("First seen", <Mono size="sm">{first}</Mono>);
      row("Last seen", <Mono size="sm">{last}</Mono>);
    }
  }
  // They name no transaction, so nobody can check them: never counted with the rest (ADR-031).
  if (money && money.reported > 0)
    row("Not counted", `${plural(money.reported, "transfer")} with no signature`);
  if (money && money.dust > 0)
    row("Dust", `${plural(money.dust, "transfer")}, not counted as money`);
  const { file, line } = node.source;
  const where = `${file.slice(file.lastIndexOf("/") + 1)}, line ${count(line)}`;
  row(
    "Written in",
    onOpenFile ? (
      <Button
        variant="ghost"
        size="sm"
        className={styles.file as string}
        onClick={() => onOpenFile(file, line)}
      >
        <span title={file}>{where}</span>
      </Button>
    ) : (
      <span title={file}>{where}</span>
    ),
  );
  return rows;
}

function Head({
  found: { node, title, job },
  picked,
  onOpenFile,
  onClose,
}: {
  found: Inspected;
  picked: number;
  onOpenFile: InspectorProps["onOpenFile"];
  onClose: () => void;
}) {
  const { address } = nameOf(node);
  const words = node.kind === "claim" || node.kind === "observation" || node.kind === "hypothesis";
  const { name, text } = named(title);
  const what = words && name !== undefined ? `${KIND[node.kind]} ${name}` : KIND[node.kind];
  const statement = node.kind === "note" && node.statement !== undefined;
  // One `0x` address can be a wallet on every EVM chain, so there the chain is part of what it is.
  const kind = statement
    ? "Public statement"
    : "chain" in node && node.chain !== "solana"
      ? `${what} on ${CHAIN_NAME[node.chain]}`
      : what;
  const key = keyOf(node);
  let marks: ReactNode;
  if (words)
    marks = (
      <>
        <EvidenceTag kind={node.kind === "hypothesis" ? "hypothesis" : node.tier} />
        {"status" in node && node.status !== null && <span>{node.status}</span>}
        {node.confidence !== null && <Confidence value={node.confidence} size="md" />}
      </>
    );
  // With no job there is only the reason why, under the name.
  else if (job && job.kind !== "unknown")
    marks = (
      <span
        className={styles.job}
        style={{ "--job": tokenVar(jobToken(job.kind)) } as CSSProperties}
      >
        {JOB_LABEL[job.kind]}
      </span>
    );
  return (
    <SubjectHeader
      kind={picked > 1 ? `${kind}, last of ${count(picked)}` : kind}
      title={address && key !== null ? <MiddleTruncate value={key} /> : text}
      words={words}
      mono={address}
      marks={marks}
      note={
        job?.rule ??
        (node.kind === "unresolved"
          ? "The case names it, but doesn't hold it."
          : statement
            ? "Someone's words, not read from a chain."
            : undefined)
      }
      {...(key !== null && { copyValue: key })}
      // A record is its words in a file; an address is only named in one.
      {...((words || node.kind === "note") &&
        onOpenFile && { onOpenFile: () => onOpenFile(node.source.file, node.source.line) })}
      onClose={onClose}
    />
  );
}

/**
 * What the case says about the selection: what it is, its money, who with, what is claimed about it
 * with the tiers apart, and where that is written. A part with nothing to say isn't there, and with
 * nothing selected neither is the pane. Pressing anything in it selects that, so every view follows.
 */
export function Inspector({
  index,
  error = null,
  headings,
  onJump = () => {},
  onOpenFile,
  store = sessionSelection,
  className,
}: InspectorProps) {
  const selectedIds = useSelection((state) => state.selectedIds, store);
  // With many selected, the one picked last is the one being looked at.
  const id = selectedIds.at(-1);
  const api = useMemo(() => index && createQueryApi(index), [index]);
  const found = useMemo(
    () => (index && api && id !== undefined ? inspect(index, id, api) : null),
    [index, api, id],
  );
  const { select, hover, clearSelection } = store.getState();
  const go = (node: string) => {
    hover(null);
    select([node]);
  };
  const close = () => {
    hover(null);
    clearSelection();
  };

  let body: ReactNode = null;
  if (error !== null) body = <ErrorState title="The case couldn't be read" detail={error} />;
  else if (index === null) body = <LoadingState rows={6} label="Loading the case" />;
  else if (found) {
    const { money, launches, feePayer } = found;
    const lists = [
      ...(feePayer ? [{ title: "Fee paid by", parties: [rowOf(feePayer)] }] : []),
      ...(money
        ? [
            { title: "From", parties: money.in.parties.map(rowOf) },
            { title: "To", parties: money.out.parties.map(rowOf) },
          ]
        : []),
      {
        title: found.node.kind === "token" ? "Launched by" : "Launched",
        parties: launches.map(rowOf),
      },
    ];
    const figures = figuresOf(found);
    const listed = figures.length > 0 || lists.some(({ parties }) => parties.length > 0);
    type At = { node: string };
    body = (
      // A new selection starts from the top, with every list short again.
      <div key={id} className={styles.sections}>
        <Head found={found} picked={selectedIds.length} onOpenFile={onOpenFile} onClose={close} />
        {listed && (
          <FlowSection
            figures={figures}
            lists={lists}
            onOpen={(party) => go(party.id)}
            onPoint={(party) => hover(party?.id ?? null)}
          />
        )}
        <ClaimsSection
          title="In the case"
          claims={found.claims}
          // A claim is its own node; a pattern's is the first transaction it rests on.
          onOpen={(claim) => go((claim as unknown as At).node)}
        />
        <ReceiptsSection
          title="Rests on"
          receipts={found.receipts}
          onOpen={(receipt) =>
            receipt.type === "file" && !receipt.missing && onOpenFile
              ? onOpenFile(receipt.id)
              : go((receipt as unknown as At).node)
          }
        />
        <BacklinksSection
          title="Mentioned in"
          links={found.links}
          onOpen={(link) => {
            const { node, file, line } = link as unknown as InspectedLink;
            if (onOpenFile) onOpenFile(file, line);
            else go(node);
          }}
        />
        {headings && headings.length > 0 && <OutlineSection headings={headings} onJump={onJump} />}
        <PropertiesSection rows={factsOf(found, onOpenFile)} className={styles.facts as string} />
      </div>
    );
  }
  if (body === null) return null;

  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of the panel, not a form's fieldset.
    <div
      role="group"
      data-testid="inspector"
      data-node={error === null ? found?.node.id : undefined}
      aria-label="Inspector"
      className={[styles.root, className].filter(Boolean).join(" ")}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === "Escape" && !event.defaultPrevented) close();
      }}
    >
      <ScrollArea key={id} className={styles.scroll}>
        <div className={styles.body}>{body}</div>
      </ScrollArea>
    </div>
  );
}
