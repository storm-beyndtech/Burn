import { AGENT_RUN_RESULT_WORDS, type AgentRun, costUnits, tookWords } from "@burn/case-model";
import {
  Amount,
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  MiddleTruncate,
  Mono,
  PropertyRow,
  ScrollArea,
  SectionHeader,
  SubjectHeader,
  Timestamp,
} from "@burn/ui";
import { useId, useState } from "react";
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
  /** Adds a close button; Escape does the same. */
  onClose?: () => void;
  className?: string;
};

/** What was sent or came back: JSON opened out, anything else as it is. */
function Said({ title, text }: { title: string; text: string }) {
  const json = indentJson(text);
  const [collapsed, setCollapsed] = useState(false);
  const id = useId();
  return (
    <section className={styles.part}>
      <SectionHeader
        title={title}
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        controls={id}
      />
      <div id={id} hidden={collapsed}>
        <CodeViewer
          bare
          title={title}
          text={json ?? text}
          language={json === null ? "text" : "json"}
        />
      </div>
    </section>
  );
}

/** How it ended, in the colour the waterfall gives it. */
const TONE: Record<AgentRun["result"], "success" | "danger" | "neutral"> = {
  ok: "success",
  cached: "success",
  error: "danger",
  timeout: "danger",
  refused: "neutral",
};

function Fields({ call, onClose }: { call: AgentRun; onClose: (() => void) | undefined }) {
  const { cost } = call;
  return (
    <>
      <SubjectHeader
        className={styles.part as string}
        kind="Agent call"
        title={call.tool}
        mono
        marks={<Badge tone={TONE[call.result]}>{AGENT_RUN_RESULT_WORDS[call.result]}</Badge>}
        {...(call.reason !== undefined && { note: call.reason })}
        {...(onClose && { onClose })}
      />
      <dl className={`${styles.part} ${styles.fields}`}>
        <PropertyRow label="Took">
          {tookWords(Date.parse(call.end) - Date.parse(call.start))}
        </PropertyRow>
        <PropertyRow label="Cost">
          <Amount {...costUnits(cost.credits)} unit="credits" />
        </PropertyRow>
        {cost.usd !== null && (
          <PropertyRow label="Price">
            <Amount {...costUnits(cost.usd, 2)} unit="USD" />
          </PropertyRow>
        )}
        <PropertyRow label="Started">
          <Timestamp value={call.start} tz="UTC" className={styles.when as string} />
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
      {call.response !== undefined && <Said title="Response" text={call.response} />}
      <dl className={`${styles.part} ${styles.fields}`}>
        <PropertyRow label="Run" copyValue={call.run}>
          <Mono size="sm">{call.run}</Mono>
        </PropertyRow>
        <PropertyRow label="Call" copyValue={call.id}>
          <Mono size="sm">{call.id}</Mono>
        </PropertyRow>
      </dl>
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
  onClose,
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
  else if (call) body = <Fields call={call} onClose={onClose} />;
  return (
    <article
      data-testid="agent-call-viewer"
      aria-label="Agent call"
      className={[styles.root, className].filter(Boolean).join(" ")}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onClose?.();
      }}
    >
      <ScrollArea className={styles.scroll}>
        <div className={styles.body}>{body}</div>
      </ScrollArea>
    </article>
  );
}
