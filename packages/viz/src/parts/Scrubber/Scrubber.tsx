import { IconButton, Timestamp } from "@burn/ui";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import type { CaseClock } from "../../projections/clock";
import styles from "./Scrubber.module.css";

export type ScrubberState = {
  /** The cursor, in milliseconds since the epoch. */
  value: number;
  playing: boolean;
};

export type ScrubberProps = {
  /** The case's first and last moment, in milliseconds since the epoch. */
  domain: readonly [number, number];
  value: number;
  playing: boolean;
  /** The case's elastic clock (BW-06-26): waits fold. Without it the rail is linear. */
  clock?: CaseClock | undefined;
  /** The cursor and play state after a scrub, a key, play or pause, or a step. */
  onChange: (next: ScrubberState) => void;
  /** No case loaded, or nothing to replay. */
  disabled?: boolean;
  className?: string;
};

/** One step: a hundredth of the clock. Shift moves ten. */
const STEPS = 100;

const clamp = (value: number, [from, to]: readonly [number, number]) =>
  Math.min(to, Math.max(from, value));

/**
 * The time cursor with play, pause and step, ported from the replay's dock clock: a 1px rail and
 * an ember head. Bound by its owner to the shared time window.
 */
export function Scrubber({
  domain,
  value,
  playing,
  clock: elastic,
  onChange,
  disabled = false,
  className,
}: ScrubberProps) {
  const clock = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [from, to] = domain;
  const span = Math.max(to - from, 0);
  const at = clamp(value, domain);
  // A place on the rail, 0 to 1, and the time there.
  const placeOf = (time: number) =>
    elastic ? elastic.placeOf(time) : span === 0 ? 0 : (time - from) / span;
  const timeAt = (place: number) => (elastic ? elastic.timeAt(place) : from + place * span);
  const share = placeOf(at);
  const moved = (steps: number) => clamp(timeAt(share + steps / STEPS), domain);

  const valueAt = (clientX: number) => {
    const rect = clock.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return at;
    return timeAt(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)));
  };

  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.currentTarget.focus();
    setActive(true);
    onChange({ value: valueAt(event.clientX), playing: false });
  };

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (active) onChange({ value: valueAt(event.clientX), playing: false });
  };

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const steps = event.shiftKey ? 10 : 1;
    const next: Record<string, number> = {
      ArrowRight: moved(steps),
      ArrowUp: moved(steps),
      ArrowLeft: moved(-steps),
      ArrowDown: moved(-steps),
      PageUp: moved(10),
      PageDown: moved(-10),
      Home: from,
      End: to,
    };
    const target = next[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setActive(true);
    onChange({ value: target, playing: false });
  };

  const readout = new Date(at).toISOString();
  return (
    <div
      data-testid="scrubber"
      data-disabled={disabled ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <IconButton
        icon={playing ? "pause" : "play"}
        label={playing ? "Pause replay" : "Play replay"}
        size="sm"
        disabled={disabled}
        onClick={() => onChange({ value: at >= to ? from : at, playing: !playing })}
      />
      <IconButton
        icon="step"
        label="Step forward"
        size="sm"
        disabled={disabled || at >= to}
        onClick={() => onChange({ value: moved(1), playing: false })}
      />
      <Timestamp value={at} format="clock" className={styles.readout as string} />
      <div
        ref={clock}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label="Case clock"
        aria-valuemin={from}
        aria-valuemax={to}
        aria-valuenow={at}
        aria-valuetext={`${readout.slice(0, 10)} ${readout.slice(11, 19)} UTC`}
        aria-disabled={disabled || undefined}
        data-active={active ? "" : undefined}
        className={styles.clock}
        onPointerDown={press}
        onPointerMove={drag}
        onPointerUp={() => setActive(false)}
        onPointerCancel={() => setActive(false)}
        onKeyDown={keys}
        onKeyUp={() => setActive(false)}
        onBlur={() => setActive(false)}
      >
        <span className={styles.rail} />
        {elastic?.breaks.map((wait) => (
          <span
            key={wait.start}
            className={styles.break}
            data-testid="scrubber-break"
            title={`${wait.label} with nothing on record`}
            style={{ left: `${wait.from * 100}%`, width: `${(wait.to - wait.from) * 100}%` }}
          />
        ))}
        <span className={styles.head} style={{ left: `${share * 100}%` }} />
      </div>
    </div>
  );
}
