import {
  type CaseIndex,
  comparePaths,
  createQueryApi,
  type IndexedNode,
  Receipt,
  SolanaSignature,
} from "@burn/case-model";
import {
  EmptyState,
  EntityChip,
  type EntityChipProps,
  ErrorState,
  LoadingState,
  MiddleTruncate,
  Mono,
  PaneHeader,
  PropertyRow,
  ReceiptChip,
  ScrollArea,
  Text,
  Timestamp,
} from "@burn/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ViewerProps } from "../types";
import styles from "./ReceiptViewer.module.css";

/** A wallet, token, program or transaction of the case that the receipt is about. */
export type ReceiptEntity = Pick<EntityChipProps, "kind" | "id" | "label">;

export type ReceiptViewerProps = {
  /** The chain read; null when there is none to show. */
  receipt: Receipt | null;
  /** The file with the response's bytes, beside the receipt. */
  response?: string;
  /** What in the case it is about: what was asked for first, then what that touches. */
  entities?: readonly ReceiptEntity[];
  onOpenEntity: (entity: ReceiptEntity) => void;
  onOpenFile: (path: string) => void;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

const digest = (value: string) => <MiddleTruncate value={value} head={15} tail={8} />;

function Fields({
  receipt,
  response,
  entities,
  onOpenEntity,
  onOpenFile,
}: Required<Pick<ReceiptViewerProps, "entities" | "onOpenEntity" | "onOpenFile">> & {
  receipt: Receipt;
  response: string | undefined;
}) {
  const { anchor } = receipt;
  return (
    <>
      <dl className={styles.fields}>
        <PropertyRow label="Read at">
          <Timestamp value={receipt.fetchedAt} tz="UTC" />
        </PropertyRow>
        <PropertyRow label="Finality">{receipt.finality}</PropertyRow>
        <PropertyRow label="Slot" {...(anchor && { copyValue: anchor.number })}>
          {anchor && <Mono size="sm">{anchor.number}</Mono>}
        </PropertyRow>
        {anchor?.hash && (
          <PropertyRow label="Block hash" copyValue={anchor.hash}>
            <Mono size="sm">
              <MiddleTruncate value={anchor.hash} />
            </Mono>
          </PropertyRow>
        )}
        {(
          [
            ["Digest", receipt.digest],
            ["Response digest", receipt.rawDigest],
            ["Request key", receipt.requestKey],
          ] as const
        ).map(([label, value]) => (
          <PropertyRow key={label} label={label} copyValue={value}>
            <Mono size="sm">{digest(value)}</Mono>
          </PropertyRow>
        ))}
        <PropertyRow label="Rules">{receipt.rules}</PropertyRow>
      </dl>
      <Text as="p" size="sm" tone="muted" className={styles.note as string}>
        The digests aren't checked here. <Mono size="sm">burn verify</Mono> checks them against the
        case's files.
      </Text>

      <Text as="h3" size="md" weight="semibold" className={styles.heading as string}>
        In this case
      </Text>
      {entities.length === 0 ? (
        <Text as="p" size="sm" tone="muted" className={styles.note as string}>
          Nothing it asked about is in the case.
        </Text>
      ) : (
        <ul className={styles.entities}>
          {entities.map((entity) => (
            <li key={`${entity.kind}:${entity.id}`} className={styles.entity}>
              <EntityChip {...entity} onOpen={() => onOpenEntity(entity)} />
            </li>
          ))}
        </ul>
      )}

      <Text as="h3" size="md" weight="semibold" className={styles.heading as string}>
        What was asked
      </Text>
      <pre className={styles.params}>{JSON.stringify(receipt.params, null, 2)}</pre>
      {response !== undefined && (
        <div className={styles.response}>
          <ReceiptChip sourceId={response} sourceType="file" onOpen={() => onOpenFile(response)} />
        </div>
      )}
    </>
  );
}

/** One chain read: what was asked, when, where the chain stood, and what it is about. */
export function ReceiptViewer({
  receipt,
  response,
  entities = [],
  onOpenEntity,
  onOpenFile,
  loading = false,
  error,
  onRetry,
  className,
}: ReceiptViewerProps) {
  let body = (
    <EmptyState icon="receipt" title="No receipt" body="Pick a receipt to see what it holds." />
  );
  if (error !== undefined) {
    body = (
      <ErrorState
        title="The receipt couldn't be read"
        detail={error}
        {...(onRetry && { onRetry })}
      />
    );
  } else if (loading) {
    body = <LoadingState rows={6} label="Loading the receipt" />;
  } else if (receipt) {
    body = (
      <Fields
        receipt={receipt}
        response={response}
        entities={entities}
        onOpenEntity={onOpenEntity}
        onOpenFile={onOpenFile}
      />
    );
  }
  const shown = error === undefined && !loading ? receipt : null;
  return (
    <article
      data-testid="receipt-viewer"
      aria-label="Receipt"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <PaneHeader
        title={shown?.method ?? "Receipt"}
        {...(shown && { subtitle: `${shown.chain} · ${shown.network}` })}
      />
      <ScrollArea className={styles.scroll}>
        <div className={styles.body}>{body}</div>
      </ScrollArea>
    </article>
  );
}

type Key = Extract<IndexedNode, { address: string } | { signature: string }>;
const keyed = (node: IndexedNode): node is Key => "address" in node || "signature" in node;
const entityOf = (node: Key): ReceiptEntity => {
  const id = "signature" in node ? node.signature : node.address;
  // A label the index made by shortening the id says no more than the id.
  const named = !node.label.includes("…");
  return { kind: node.kind, id, ...(named && node.label !== id && { label: node.label }) };
};

/** What the read asked for that the case knows, then what those transactions touch. */
export function entitiesOf({ params }: Receipt, index: CaseIndex): ReceiptEntity[] {
  const asked = new Set(params.filter((each): each is string => typeof each === "string"));
  const found = new Map<string, ReceiptEntity>();
  const touched = new Map<string, ReceiptEntity>();
  index.graph.forEachNode((id, node) => {
    if (keyed(node) && asked.has(entityOf(node).id)) found.set(id, entityOf(node));
  });
  const { inTransaction } = createQueryApi(index);
  for (const entity of found.values()) {
    if (entity.kind !== "tx") continue;
    for (const edge of inTransaction(entity.id))
      for (const end of index.graph.extremities(edge)) {
        const node = index.graph.getNodeAttributes(end);
        if (keyed(node)) touched.set(end, entityOf(node));
      }
  }
  for (const id of found.keys()) touched.delete(id);
  const byId = (a: ReceiptEntity, b: ReceiptEntity) => comparePaths(a.id, b.id);
  // A signature is an entity by its shape, known to the case or not.
  const unknown = [...asked]
    .filter((id) => SolanaSignature.safeParse(id).success)
    .filter((id) => ![...found.values()].some((entity) => entity.id === id))
    .map((id): ReceiptEntity => ({ kind: "tx", id }));
  return [...unknown, ...[...found.values()].sort(byId), ...[...touched.values()].sort(byId)];
}

/** `receipts/<digest>.json`, and not the response beside it (ADR-042). */
export const isReceiptFile = (path: string) => /^receipts\/[0-9a-f]{64}\.json$/.test(path);

type Read = { path: string; receipt?: Receipt; error?: string };

/** The viewer in a tab: reads the receipt's file, and finds what it is about in the index. */
export function ReceiptTab({ item, index, read, onOpen }: ViewerProps) {
  const [state, setState] = useState<Read | null>(null);
  const load = useCallback(() => {
    let live = true;
    setState(null);
    read(item.id)
      .then((bytes) => Receipt.parse(JSON.parse(new TextDecoder().decode(bytes))))
      .then(
        (receipt) => live && setState({ path: item.id, receipt }),
        (reason: unknown) =>
          live &&
          setState({
            path: item.id,
            error: reason instanceof Error ? reason.message : String(reason),
          }),
      );
    return () => {
      live = false;
    };
  }, [item.id, read]);
  useEffect(load, [load]);
  const current = state?.path === item.id ? state : null;
  const receipt = current?.receipt ?? null;
  const entities = useMemo(
    () => (receipt && index ? entitiesOf(receipt, index) : []),
    [receipt, index],
  );
  return (
    <ReceiptViewer
      receipt={receipt}
      response={item.id.replace(/\.json$/, ".response.json")}
      entities={entities}
      loading={current === null}
      {...(current?.error !== undefined && { error: current.error, onRetry: load })}
      onOpenEntity={({ kind, id, label }) => onOpen({ type: kind, id, title: label ?? id })}
      onOpenFile={(path) => onOpen({ type: "file", id: path, title: path })}
    />
  );
}
