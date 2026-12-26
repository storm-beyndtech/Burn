import { type CaseIndex, CHAIN_NAME, createQueryApi, type IndexedNode } from "@burn/case-model";
import {
  Address,
  BacklinksSection,
  ClaimsSection,
  Confidence,
  EmptyState,
  ErrorState,
  EvidenceTag,
  type Heading,
  Mono,
  OutlineSection,
  PaneHeader,
  PropertiesSection,
  type Property,
  ReceiptsSection,
  ScrollArea,
} from "@burn/ui";
import {
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
  type When,
  whenText,
} from "@burn/viz";
import { type ReactNode, useMemo } from "react";
import styles from "./Inspector.module.css";
import { type Inspected, inspect, KIND } from "./inspect";

export type InspectorProps = {
  /** The case's knowledge-graph index; null while the case loads. */
  index: CaseIndex | null;
  /** Why the case couldn't be read. Shown instead of the sections. */
  error?: string | null;
  /** The headings of the note in the tab in front. Left out when no note is open. */
  headings?: readonly Heading[];
  onJump?: (heading: Heading) => void;
  /** The selection every view shares; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/** A case that gives only the day gets only the day: no time it doesn't state. */
const whenWords = ({ time, day }: When) => whenText(time, day !== undefined);
const count = (n: number) => n.toLocaleString("en-US");

/** What the case says about the node itself. A row the case has no answer for shows as a gap. */
function rowsOf(
  { node, title, seen, transfers, transaction }: Inspected,
  index: CaseIndex,
  selected: number,
): Property[] {
  const rows: Property[] = [];
  const row = (label: string, value: ReactNode, copyValue?: string) =>
    rows.push({ label, value, ...(copyValue !== undefined && { copyValue }) });
  const more = selected > 1 ? `, last of ${count(selected)} selected` : "";
  row("Kind", `${KIND[node.kind]}${more}`);
  // The header has one line; a record's words are the point of it, so they are here in full.
  if (node.kind === "claim") row("Says", title);
  if (node.kind === "observation" || node.kind === "hypothesis") row("Name", title);
  if ("address" in node)
    row("Address", <Address kind={node.kind} value={node.address} />, node.address);
  if ("signature" in node)
    row(
      "chain" in node && node.chain !== "solana" ? "Transaction hash" : "Signature",
      <Address kind="tx" value={node.signature} />,
      node.signature,
    );
  if ("chain" in node && node.chain !== "solana") row("Chain", CHAIN_NAME[node.chain]);
  if (node.kind === "wallet" && node.part !== undefined) row("In the case", node.part);
  if (node.kind === "note" && node.statement) {
    row("Known as", "A public statement, not read from a chain");
    row("Said by", node.statement.by);
    row("Said at", node.statement.time && whenText(Date.parse(node.statement.time), false));
  }
  if (node.kind === "unresolved") row("In the case", "No, it is only named");
  if (node.kind === "claim") row("Known as", <EvidenceTag kind={node.tier} />);
  if (node.kind === "observation") row("Known as", <EvidenceTag kind="observed" />);
  if (node.kind === "hypothesis") row("Known as", <EvidenceTag kind="hypothesis" />);
  if ("status" in node) row("Status", node.status);
  if ("confidence" in node) row("Confidence", <Confidence value={node.confidence} size="md" />);
  if (transfers) {
    row("Transfers in", count(transfers.in));
    row("Transfers out", count(transfers.out));
    // They name no transaction, so nobody can check them: never counted with the rest (ADR-031).
    if (transfers.reported > 0) row("Reported, no signature", count(transfers.reported));
  }
  if (transaction) {
    const payer = transaction.feePayer === null ? null : payerOf(index, transaction.feePayer);
    row("Transfers", count(transaction.transfers));
    row("Fee payer", payer && <Address kind="wallet" value={payer} />, payer ?? undefined);
  }
  if (transaction || transfers || node.kind === "token") {
    const first = seen && whenWords(seen.first);
    const last = seen && whenWords(seen.last);
    if (first !== null && first === last) row("Seen", <Mono size="sm">{first}</Mono>);
    else {
      row("First seen", first && <Mono size="sm">{first}</Mono>);
      row("Last seen", last && <Mono size="sm">{last}</Mono>);
    }
  }
  const { file, line } = node.source;
  row("Written in", <Mono size="sm">{`${file}:${line}`}</Mono>, `${file}:${line}`);
  return rows;
}

const payerOf = (index: CaseIndex, id: string) => {
  const payer: IndexedNode = index.graph.getNodeAttributes(id);
  return "address" in payer ? payer.address : null;
};

/**
 * What the case says about the selection: its properties, the claims about it with their tiers
 * apart, the receipts behind those, and what links to it. Pressing any of them selects it, so
 * every view follows.
 */
export function Inspector({
  index,
  error = null,
  headings,
  onJump = () => {},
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
  const rows = useMemo(
    () => (found && index ? rowsOf(found, index, selectedIds.length) : []),
    [found, index, selectedIds.length],
  );
  const loading = index === null;
  const select = (node: string) => store.getState().select([node]);

  let body: ReactNode;
  if (error !== null) body = <ErrorState title="The case couldn't be read" detail={error} />;
  else if (!loading && !found) {
    body =
      id === undefined ? (
        <EmptyState
          icon="info"
          title="Nothing selected"
          body="Pick something in the map or the graph to see what the case says about it."
        />
      ) : (
        <EmptyState
          icon="info"
          title="Not in this case"
          body="The case doesn't hold what is selected."
        />
      );
  } else {
    body = (
      <>
        <PropertiesSection title="Properties" rows={rows} loading={loading} />
        <ClaimsSection
          claims={found?.claims ?? []}
          loading={loading}
          onOpen={(claim) => select(claim.id)}
          onOpenReceipt={(receipt) => select((receipt as Inspected["receipts"][number]).node)}
        />
        <ReceiptsSection
          receipts={found?.receipts ?? []}
          loading={loading}
          onOpen={(receipt) => select((receipt as Inspected["receipts"][number]).node)}
        />
        <BacklinksSection
          links={found?.links ?? []}
          loading={loading}
          onOpen={(link) => select((link as Inspected["links"][number]).node)}
        />
      </>
    );
  }

  const shown = error === null ? found : null;
  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of the panel, not a form's fieldset.
    <div
      role="group"
      data-testid="inspector"
      data-node={shown?.node.id}
      aria-label="Inspector"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      {shown && <PaneHeader title={shown.title} />}
      <ScrollArea className={styles.scroll}>
        <div className={styles.sections}>
          {body}
          {headings && error === null && <OutlineSection headings={headings} onJump={onJump} />}
        </div>
      </ScrollArea>
    </div>
  );
}
