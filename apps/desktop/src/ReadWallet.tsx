import { Button, ProgressBar, Text, TextInput } from "@burn/ui";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import styles from "./ReadWallet.module.css";

/** Whose endpoint is in use, and what it serves. The URL itself never comes back (ADR-058). */
export interface Endpoint {
  provider: string;
  network: string;
  /** It is there at the next start too. */
  kept: boolean;
}

/** The endpoint in use, if there is one, and whether the machine has somewhere to keep one. */
export interface Known {
  endpoint: Endpoint | null;
  keeps: boolean;
}

export interface Ask {
  target: string;
  limit: number;
  /** What to call the new case; null reads into the one that is open. */
  name: string | null;
}

export interface Progress {
  read: number;
  of: number | null;
  transfers: number;
}

export interface Done extends Progress {
  gaps: readonly string[];
  stopped: boolean;
}

/** The Rust side (`src-tauri/src/chain.rs`), or a test's. */
export interface ChainReader {
  endpoint(): Promise<Known>;
  giveEndpoint(url: string): Promise<Endpoint>;
  forgetEndpoint(): Promise<unknown>;
  read(ask: Ask, onProgress: (progress: Progress) => void): Promise<Done>;
  stop(): Promise<unknown>;
  /** Opens what was just read. */
  open(): Promise<unknown>;
}

export interface ReadWalletProps {
  chain: ChainReader;
  /** The open case, if it is a folder: the wallet can be added to it. */
  openCase?: string;
  /** Closes the tab, once there is a case to see instead. */
  onClose: () => void;
}

const PUBLIC = "https://api.mainnet-beta.solana.com";
const LIMITS = [20, 100, 500];
/** A signature is 64 bytes, which base58 writes in 86 to 88 characters; an address is 32 in 44 at most. */
const isTransaction = (target: string) => target.length > 60;
const some = (count: number, what: string) =>
  `${count.toLocaleString("en")} ${what}${count === 1 ? "" : "s"}`;

/** A name for a case nobody has named: the wallet's ends, as Burn shows an address. */
const nameFor = (target: string) =>
  target.length < 32 ? "" : `Wallet ${target.slice(0, 4)}-${target.slice(-4)}`;

/** Asks for an endpoint and a wallet, reads it into a case and opens that (BW-08-12). */
export function ReadWallet({ chain, openCase, onClose }: ReadWalletProps) {
  // Undefined until the Rust side has said whether there is one.
  const [endpoint, setEndpoint] = useState<Endpoint | null>();
  const [keeps, setKeeps] = useState(false);
  const [url, setUrl] = useState("");
  const [typed, setTyped] = useState("");
  const [limit, setLimit] = useState(100);
  const [named, setNamed] = useState("");
  const [adding, setAdding] = useState(false);
  const [progress, setProgress] = useState<Progress>();
  const [stopping, setStopping] = useState(false);
  const [done, setDone] = useState<Done>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const running = useRef(false);
  const id = useId();

  useEffect(() => {
    chain.endpoint().then(
      (now) => {
        setKeeps(now.keeps);
        setEndpoint(now.endpoint);
      },
      () => setEndpoint(null),
    );
  }, [chain]);
  const known = endpoint !== undefined;
  useEffect(() => {
    if (known) first.current?.focus();
  }, [known]);
  // Its tab closed, nobody is waiting for the rest.
  useEffect(
    () => () => {
      if (running.current) void chain.stop();
    },
    [chain],
  );

  const target = typed.trim();
  const name = named.trim() || nameFor(target);
  const ready = target !== "" && (endpoint || url.trim() !== "") && (adding || name !== "");

  const open = async () => {
    onClose();
    await chain.open();
  };

  const forget = async () => {
    setError(undefined);
    setEndpoint(null);
    try {
      await chain.forgetEndpoint();
    } catch (reason) {
      setError(String(reason));
    }
  };

  const read = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(undefined);
    running.current = true;
    try {
      if (!endpoint) {
        setEndpoint(await chain.giveEndpoint(url));
        setUrl("");
      }
      setProgress({ read: 0, of: null, transfers: 0 });
      const result = await chain.read({ target, limit, name: adding ? null : name }, setProgress);
      running.current = false;
      // All of it is there: nothing to say that the map doesn't.
      if (result.gaps.length === 0 && !result.stopped && result.read > 0) await open();
      else setDone(result);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      running.current = false;
      setBusy(false);
      setStopping(false);
      setProgress(undefined);
    }
  };

  if (!known) return null;
  if (done) return <Result done={done} onOpen={() => void open()} />;
  return (
    <div className={styles.scroll}>
      <form
        className={styles.root}
        onSubmit={(event) => void read(event)}
        // Every button here is a plain one, so Enter in a field has to be told what it does.
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }}
      >
        <Text as="h2" size="h2" weight="semibold" className={styles.title}>
          Read a wallet
        </Text>
        <div className={styles.field}>
          <Label {...(!endpoint && { htmlFor: `${id}-rpc` })}>RPC URL</Label>
          {endpoint ? (
            <div className={styles.row}>
              <Text size="md">
                {endpoint.provider}, {endpoint.network}
              </Text>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                onClick={() => setEndpoint(null)}
                aria-label="Change the RPC URL"
              >
                Change
              </Button>
              {endpoint.kept && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => void forget()}
                  aria-label="Forget the RPC URL"
                >
                  Forget
                </Button>
              )}
            </div>
          ) : (
            <>
              <TextInput
                id={`${id}-rpc`}
                ref={first}
                value={url}
                onChange={setUrl}
                placeholder="https://"
                disabled={busy}
                aria-describedby={`${id}-kept`}
              />
              <Text as="p" size="sm" tone="muted" className={styles.hint} id={`${id}-kept`}>
                {keeps
                  ? "Kept in Windows' own password store, on this computer only."
                  : "Burn forgets it when you close the app."}
              </Text>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => setUrl(PUBLIC)}>
                Use Solana's public one, which is slow
              </Button>
            </>
          )}
        </div>
        <div className={styles.field}>
          <Label htmlFor={`${id}-target`}>Wallet or transaction</Label>
          <TextInput
            id={`${id}-target`}
            {...(endpoint && { ref: first })}
            value={typed}
            onChange={setTyped}
            disabled={busy}
          />
        </div>
        {!isTransaction(target) && (
          <Choice
            legend="Latest transactions"
            value={String(limit)}
            options={LIMITS.map((each) => [String(each), String(each)])}
            onChange={(each) => setLimit(Number(each))}
            disabled={busy}
          />
        )}
        {openCase !== undefined && (
          <Choice
            legend="Goes in"
            value={adding ? "open" : "new"}
            options={[
              ["new", "A new case"],
              ["open", openCase],
            ]}
            onChange={(each) => setAdding(each === "open")}
            disabled={busy}
          />
        )}
        {!adding && (
          <div className={styles.field}>
            <Label htmlFor={`${id}-name`}>Name of the case</Label>
            <TextInput
              id={`${id}-name`}
              value={named}
              onChange={setNamed}
              placeholder={nameFor(target)}
              disabled={busy}
              aria-describedby={`${id}-where`}
            />
            <Text as="p" size="sm" tone="muted" className={styles.hint} id={`${id}-where`}>
              Kept on this computer only, in your Burn folder.
            </Text>
          </div>
        )}
        {error !== undefined && (
          <div role="alert" ref={(line) => line?.scrollIntoView?.({ block: "center" })}>
            <Text as="p" size="md" tone="danger" className={styles.hint}>
              {error}
            </Text>
          </div>
        )}
        {busy ? (
          <Reading
            progress={progress}
            stopping={stopping}
            onStop={() => {
              setStopping(true);
              void chain.stop();
            }}
          />
        ) : (
          <Button
            variant="primary"
            className={styles.act}
            disabled={!ready}
            onClick={(event) => event.currentTarget.form?.requestSubmit()}
          >
            Read
          </Button>
        )}
      </form>
    </div>
  );
}

function Label({ htmlFor, children }: { htmlFor?: string; children: string }) {
  return (
    <Text
      as={htmlFor === undefined ? "span" : "label"}
      size="md"
      tone="muted"
      {...(htmlFor !== undefined && { htmlFor })}
    >
      {children}
    </Text>
  );
}

/** One of a few. The arrows go between them, as between any radio buttons. */
function Choice({
  legend,
  value,
  options,
  onChange,
  disabled,
}: {
  legend: string;
  value: string;
  options: readonly (readonly [value: string, label: string])[];
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={styles.field} disabled={disabled}>
      <Text as="legend" size="md" tone="muted" className={styles.legend}>
        {legend}
      </Text>
      <div className={styles.row}>
        {options.map(([each, label]) => (
          <label key={each} className={styles.option}>
            <input
              type="radio"
              name={name}
              checked={each === value}
              onChange={() => onChange(each)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Reading({
  progress,
  stopping,
  onStop,
}: {
  progress: Progress | undefined;
  stopping: boolean;
  onStop: () => void;
}) {
  const { read = 0, of = null, transfers = 0 } = progress ?? {};
  const said = !progress
    ? "Checking the RPC URL"
    : of === null
      ? "Reading its history"
      : `${read.toLocaleString("en")} of ${some(of, "transaction")}, ${some(transfers, "transfer")}`;
  return (
    <div className={styles.field}>
      <ProgressBar label="Reading" {...(of ? { value: read / of } : {})} />
      <div className={styles.between}>
        <Text size="md" tone="muted" className={styles.count}>
          {said}
        </Text>
        <Button variant="secondary" loading={stopping} disabled={!progress} onClick={onStop}>
          Stop
        </Button>
      </div>
    </div>
  );
}

/** What there is to know before the case opens: it was stopped, or something is missing. */
function Result({ done, onOpen }: { done: Done; onOpen: () => void }) {
  const { read, of, gaps, stopped } = done;
  const button = useRef<HTMLDivElement>(null);
  useEffect(() => button.current?.querySelector("button")?.focus(), []);
  const title = stopped
    ? "Stopped"
    : gaps.length > 0
      ? `${some(gaps.length, "read")} couldn't be finished`
      : "No transactions found";
  return (
    <div className={styles.scroll}>
      <div className={styles.root}>
        <Text as="h2" size="h2" weight="semibold" className={styles.title}>
          {title}
        </Text>
        <Text as="p" size="md" tone="muted" className={styles.hint}>
          {read === 0
            ? "The chain gave no transaction for this address."
            : `${of === null ? read : `${read.toLocaleString("en")} of ${some(of, "transaction")}`} read. They are in the case.`}
        </Text>
        {gaps.length > 0 && (
          <ul className={styles.gaps}>
            {gaps.map((gap) => (
              <li key={gap}>
                <Text size="sm" tone="muted">
                  {gap}
                </Text>
              </li>
            ))}
          </ul>
        )}
        <div ref={button}>
          <Button variant="primary" onClick={onOpen}>
            Open the case
          </Button>
        </div>
      </div>
    </div>
  );
}
