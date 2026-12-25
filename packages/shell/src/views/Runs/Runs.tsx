import {
  AGENT_RUN_RESULT_WORDS,
  type AgentRun,
  type AgentRunResult,
  tookWords,
} from "@burn/case-model";
import {
  Badge,
  EmptyState,
  ErrorState,
  ListRow,
  LoadingState,
  ScrollArea,
  SectionHeader,
  Timestamp,
} from "@burn/ui";
import {
  Credits,
  callNode,
  callsBetween,
  RESULT_TONE,
  type Rollup,
  rollup,
  type SelectionStore,
  selection as sessionSelection,
  useSelection,
} from "@burn/viz";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./Runs.module.css";

export type RunsProps = {
  /** The case's agent calls, from `agent-runs.jsonl` (ADR-021); null while the case loads. */
  runs: readonly AgentRun[] | null;
  /** Why the case couldn't be read. Shown instead of the list. */
  error?: string | null;
  /** The selection every view shares, with the time window; the session's store by default. */
  store?: SelectionStore;
  className?: string;
};

/** How many calls of a group are listed at a time. */
const STEP = 50;

const count = (n: number) => n.toLocaleString("en-US");
const keyOf = (tool: string, result: AgentRunResult) => JSON.stringify([tool, result]);

type Group = {
  key: string;
  result: AgentRunResult;
  calls: readonly AgentRun[];
  sum: Rollup["byResult"][number];
};
type Tool = { name: string; groups: readonly Group[]; sum: Rollup["byTool"][number] };

/** The dearest tool first; in each, what is done before what failed. */
function toolsOf(calls: readonly AgentRun[]): { tools: Tool[]; total: Rollup["total"] } {
  const { byTool, total } = rollup(calls);
  const tools = byTool.map((sum): Tool => {
    const own = calls.filter((call) => call.tool === sum.key);
    return {
      name: sum.key,
      sum,
      groups: rollup(own).byResult.map((row) => ({
        key: keyOf(sum.key, row.key),
        result: row.key,
        sum: row,
        calls: own.filter((call) => call.result === row.key),
      })),
    };
  });
  return { tools, total };
}

/** How long it took and what it cost. The row is narrow: whose run it was is in the call itself. */
function Facts({ call }: { call: AgentRun }) {
  return (
    <>
      {tookWords(Date.parse(call.end) - Date.parse(call.start))}
      {call.cost.credits > 0 && (
        <>
          {" "}
          · <Credits value={call.cost.credits} />
        </>
      )}
    </>
  );
}

function Calls({
  group,
  id,
  selected,
  onPick,
}: {
  group: Group;
  id: string;
  selected: string | undefined;
  onPick: (call: AgentRun) => void;
}) {
  const [asked, setAsked] = useState(STEP);
  const at = group.calls.findIndex((call) => callNode(call) === selected);
  const shown = Math.max(asked, Math.ceil((at + 1) / STEP) * STEP);
  const left = group.calls.length - shown;
  const list = useRef<HTMLUListElement>(null);
  // A call picked in another view comes into view here.
  useEffect(() => {
    if (at < 0) return;
    list.current?.querySelector("[aria-current]")?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <ul ref={list} id={id} className={styles.calls}>
      {group.calls.slice(0, shown).map((call) => (
        <li key={call.id}>
          <ListRow
            primary={<Timestamp value={call.start} format="clock" tz="UTC" />}
            secondary={call.reason ?? <Facts call={call} />}
            selected={callNode(call) === selected}
            onClick={() => onPick(call)}
          />
        </li>
      ))}
      {left > 0 && (
        <li>
          <ListRow
            primary={`Show ${count(Math.min(STEP, left))} more`}
            meta={`${count(left)} left`}
            onClick={() => setAsked(shown + STEP)}
          />
        </li>
      )}
    </ul>
  );
}

/**
 * What the agents called, by tool and then by how it ended, with what each adds up to. Opening a
 * result lists its calls; picking one selects it, so the waterfall shows its bar.
 */
export function Runs({ runs, error = null, store = sessionSelection, className }: RunsProps) {
  const selected = useSelection((state) => state.selectedIds.at(-1), store);
  const timeWindow = useSelection((state) => state.timeWindow, store);
  const calls = useMemo(
    () => (error === null && runs ? callsBetween(runs, timeWindow) : []),
    [runs, error, timeWindow],
  );
  const { tools, total } = useMemo(() => toolsOf(calls), [calls]);
  const picked = useMemo(
    () => calls.find((call) => callNode(call) === selected),
    [calls, selected],
  );

  const id = useId();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const flip = (set: ReadonlySet<string>, key: string) => {
    const next = new Set(set);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  // The group of a call picked in another view opens; closing it again is the reader's to do.
  useEffect(() => {
    if (!picked) return;
    const { tool, result } = picked;
    setOpen((now) => new Set(now).add(keyOf(tool, result)));
    setClosed((now) => {
      const next = new Set(now);
      next.delete(tool);
      return next;
    });
  }, [picked]);

  let body: ReactNode;
  if (error !== null) body = <ErrorState title="The case couldn't be read" detail={error} />;
  else if (runs === null) body = <LoadingState rows={6} label="Loading the runs" />;
  else if (runs.length === 0) {
    body = (
      <EmptyState
        icon="agent"
        title="No agent runs"
        body="What an agent does on this case through Burn is listed here."
      />
    );
  } else if (calls.length === 0) {
    body = (
      <EmptyState
        icon="agent"
        title="None in this time window"
        body="Clear the window in the timeline to see every run."
      />
    );
  } else {
    body = (
      <>
        <p className={styles.total} data-testid="runs-total">
          <strong>
            {count(total.calls)} {total.calls === 1 ? "call" : "calls"}
          </strong>
          <span>{tookWords(total.time)}</span>
          <Credits value={total.credits} />
        </p>
        {tools.map(({ name, groups, sum }, tool) => {
          const shut = closed.has(name);
          return (
            // biome-ignore lint/a11y/useSemanticElements: a named group of the list, not a form's fieldset.
            <div key={name} role="group" aria-label={name} data-testid="runs-tool">
              <SectionHeader
                title={name}
                count={sum.calls}
                collapsed={shut}
                controls={`${id}-${tool}`}
                onToggle={() => setClosed((now) => flip(now, name))}
              />
              <div id={`${id}-${tool}`} hidden={shut}>
                <p className={styles.sum}>
                  <span>{tookWords(sum.time)}</span>
                  {sum.credits > 0 && <Credits value={sum.credits} />}
                </p>
                <ul className={styles.results}>
                  {groups.map((group) => {
                    const shown = open.has(group.key);
                    const list = `${id}-${tool}-${group.result}`;
                    return (
                      <li key={group.key}>
                        <ListRow
                          icon={shown ? "chevron-down" : "chevron-right"}
                          primary={AGENT_RUN_RESULT_WORDS[group.result]}
                          meta={
                            <Badge tone={RESULT_TONE[group.result]}>{count(group.sum.calls)}</Badge>
                          }
                          aria-expanded={shown}
                          {...(shown && { "aria-controls": list })}
                          onClick={() => setOpen((now) => flip(now, group.key))}
                        />
                        {shown && (
                          <Calls
                            group={group}
                            id={list}
                            selected={selected}
                            onPick={(call) => store.getState().select([callNode(call)])}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          );
        })}
      </>
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a named group of the panel, not a form's fieldset.
    <div
      role="group"
      data-testid="runs"
      aria-label="Runs"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <ScrollArea className={styles.scroll}>
        <div className={styles.body}>{body}</div>
      </ScrollArea>
    </div>
  );
}
