import { AGENT_RUN_RESULT_WORDS, type AgentRun, costUnits, tookWords } from "@burn/case-model";
import {
  Amount,
  EmptyState,
  ErrorState,
  LoadingState,
  MiddleTruncate,
  Mono,
  PaneHeader,
  PropertyRow,
  ScrollArea,
  Text,
  Timestamp,
} from "@burn/ui";
import { CodeViewer } from "../CodeViewer";
import styles from "./AgentCallViewer.module.css";
import { indentJson } from "./indent-json";

export type AgentCallViewerProps = {
  /** The call; null when there is none to show. */
  call: AgentRun | null;
  loading?: boolean;
  /** Why it couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

/** What was sent or came back: JSON opened out, anything else as it is. */
function Said({ title, text }: { title: string; text: string }) {
  const json = indentJson(text);
  return (
    <CodeViewer title={title} text={json ?? text} language={json === null ? "text" : "json"} />
  );
}

function Fields({ call }: { call: AgentRun }) {
  const { cost } = call;
  return (
    <>
      <dl className={styles.fields}>
        <PropertyRow label="Result">{AGENT_RUN_RESULT_WORDS[call.result]}</PropertyRow>
        {call.reason !== undefined && <PropertyRow label="Why">{call.reason}</PropertyRow>}
        <PropertyRow label="Started">
          <Timestamp value={call.start} tz="UTC" className={styles.when as string} />
        </PropertyRow>
        <PropertyRow label="Took">
          {tookWords(Date.parse(call.end) - Date.parse(call.start))}
        </PropertyRow>
        <PropertyRow label="Cost">
          <Amount {...costUnits(cost.credits)} unit="credits" />
        </PropertyRow>
        <PropertyRow label="Price">
          {cost.usd === null ? "not known" : <Amount {...costUnits(cost.usd, 2)} unit="USD" />}
        </PropertyRow>
        <PropertyRow label="Run" copyValue={call.run}>
          <Mono size="sm">{call.run}</Mono>
        </PropertyRow>
        <PropertyRow label="Call" copyValue={call.id}>
          <Mono size="sm">{call.id}</Mono>
        </PropertyRow>
        {call.producedIds.map((id) => (
          <PropertyRow key={id} label="Proposed" copyValue={id}>
            <Mono size="sm">{id}</Mono>
          </PropertyRow>
        ))}
        {call.receipts.map((digest) => (
          <PropertyRow key={digest} label="Receipt" copyValue={digest}>
            <Mono size="sm">
              <MiddleTruncate value={digest} head={9} tail={4} />
            </Mono>
          </PropertyRow>
        ))}
      </dl>
      <Said title="Request" text={call.request} />
      {call.response === undefined ? (
        <Text as="p" size="sm" tone="muted" className={styles.note as string}>
          Nothing came back.
        </Text>
      ) : (
        <Said title="Response" text={call.response} />
      )}
    </>
  );
}

/**
 * One tool call of an agent: how it ended, how long it took, what it cost, and what was asked and
 * answered. An answer can hold names and memos anyone could write on chain, so it is only ever
 * shown as text.
 */
export function AgentCallViewer({
  call,
  loading = false,
  error,
  onRetry,
  className,
}: AgentCallViewerProps) {
  let body = (
    <EmptyState icon="agent" title="No call" body="Pick an agent's call to see what it did." />
  );
  if (error !== undefined) {
    body = (
      <ErrorState title="The call couldn't be read" detail={error} {...(onRetry && { onRetry })} />
    );
  } else if (loading) body = <LoadingState rows={6} label="Loading the call" />;
  else if (call) body = <Fields call={call} />;
  const shown = error === undefined && !loading ? call : null;
  return (
    <article
      data-testid="agent-call-viewer"
      aria-label="Agent call"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <PaneHeader title={shown?.tool ?? "Agent call"} {...(shown && { subtitle: shown.run })} />
      <ScrollArea className={styles.scroll}>
        <div className={styles.body}>{body}</div>
      </ScrollArea>
    </article>
  );
}
