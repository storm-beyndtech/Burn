import styles from "./Timestamp.module.css";

export type TimestampZone = "WAT" | "UTC";

export type TimestampProps = {
  /** An ISO time or milliseconds since the epoch. Empty or unreadable shows as undated. */
  value: string | number;
  /** `abs` 2026-08-24 21:43:42, `clock` 08-24 21:43:42 (the replay's read-out), `rel` 3h ago. */
  format?: "abs" | "rel" | "clock";
  /** The zone the time is shown in; its label is always shown. WAT is UTC+1, with no daylight saving. */
  tz?: TimestampZone;
  className?: string;
};

const OFFSET: Record<TimestampZone, number> = { UTC: 0, WAT: 60 * 60 * 1000 };

const toTime = (value: string | number) =>
  typeof value === "number" ? value : value.trim() ? Date.parse(value) : Number.NaN;

/** `3s ago`, `5m ago`, `3h ago`, `2d ago`, or `in 5m` for a time ahead. */
export function relative(time: number, now: number) {
  const seconds = Math.round((now - time) / 1000);
  const ahead = seconds < 0;
  const size = Math.abs(seconds);
  const [amount, unit] =
    size < 60
      ? [size, "s"]
      : size < 3600
        ? [Math.floor(size / 60), "m"]
        : size < 86_400
          ? [Math.floor(size / 3600), "h"]
          : [Math.floor(size / 86_400), "d"];
  return ahead ? `in ${amount}${unit}` : `${amount}${unit} ago`;
}

/** The text a time shows in a format and zone, without the zone label. */
export function formatTime(
  time: number,
  format: "abs" | "rel" | "clock",
  tz: TimestampZone,
  now = Date.now(),
) {
  if (format === "rel") return relative(time, now);
  const iso = new Date(time + OFFSET[tz]).toISOString();
  return format === "abs"
    ? `${iso.slice(0, 10)} ${iso.slice(11, 19)}`
    : `${iso.slice(5, 10)} ${iso.slice(11, 19)}`;
}

/** A time value in absolute, relative or clock form, with the zone label shown. */
export function Timestamp({ value, format = "abs", tz = "UTC", className }: TimestampProps) {
  const time = toTime(value);
  const classes = [styles.root, className].filter(Boolean).join(" ");
  if (Number.isNaN(time)) {
    return (
      <span data-testid="timestamp" data-empty="" className={`${classes} ${styles.empty}`}>
        undated
      </span>
    );
  }
  const iso = new Date(time).toISOString();
  return (
    <time
      data-testid="timestamp"
      dateTime={iso}
      title={`${iso.slice(0, 19).replace("T", " ")} UTC`}
      className={classes}
    >
      {formatTime(time, format, tz)}
      {format !== "rel" && <span className={styles.zone}> {tz}</span>}
    </time>
  );
}
