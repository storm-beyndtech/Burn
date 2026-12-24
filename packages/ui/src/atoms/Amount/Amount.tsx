import styles from "./Amount.module.css";

export type AmountUnit = "SOL" | "lamports" | "ETH" | "wei" | "USD" | "token" | "credits";

export type AmountProps = {
  /**
   * A whole number of the smallest unit: lamports for SOL, wei for ETH, cents for USD. A number
   * past `Number.MAX_SAFE_INTEGER` has already lost digits, so it shows as unreadable.
   */
  value: bigint | string | number;
  unit: AmountUnit;
  /** Where the point goes. A `token` has the decimals of its mint; the rest know their own. */
  decimals?: number;
  /** Shows a plus on money that came in, and colours both ways. */
  signed?: boolean;
  /** What a token is called, in place of the word `tokens`. */
  symbol?: string;
  /**
   * To read at a glance: two decimals, or the first two that say something, and none from a
   * thousand up; cut and never rounded, with an ellipsis for what was cut. The whole amount is in the page and the title.
   */
  brief?: boolean;
  /** `lg` is a pane's figure. */
  size?: "sm" | "lg";
  className?: string;
};

const DECIMALS: Record<AmountUnit, number> = {
  SOL: 9,
  lamports: 0,
  ETH: 18,
  wei: 0,
  USD: 2,
  token: 0,
  credits: 0,
};

/** The whole number a value stands for, or null when there is none to show. */
function unitsOf(value: bigint | string | number): bigint | null {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return Number.isSafeInteger(value) ? BigInt(value) : null;
  return /^[+-]?\d+$/.test(value.trim()) ? BigInt(value.trim().replace(/^\+/, "")) : null;
}

const grouped = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, ",");

/** `68.021345678` as `68.02…`, `0.000120000` as `0.00012`, `1,204.5` as `1,204…`. */
function cut(text: string): { text: string; more: boolean } {
  const [whole = "", rest = ""] = text.split(".");
  const decimals = rest.replace(/0+$/, "");
  const lead = whole === "0" ? decimals.length - decimals.replace(/^0+/, "").length : 0;
  // From a thousand up, what follows the point is less than the eye takes in.
  const kept = whole.length > 3 ? "" : decimals.slice(0, lead + 2);
  if (kept === "") return { text: whole, more: decimals !== "" };
  return { text: `${whole}.${kept}`, more: kept.length < decimals.length };
}

/** An exact amount: every decimal its unit has, never rounded. */
export function Amount({
  value,
  unit,
  decimals = DECIMALS[unit],
  signed = false,
  symbol,
  brief = false,
  size = "sm",
  className,
}: AmountProps) {
  const classes = [styles.root, styles[size], className].filter(Boolean).join(" ");
  const units = unitsOf(value);
  if (units === null) {
    const blank = typeof value === "string" && value.trim() === "";
    return (
      <span data-testid="amount" data-empty="" className={`${classes} ${styles.empty}`}>
        {blank ? "no amount" : "unreadable amount"}
      </span>
    );
  }
  const negative = units < 0n;
  const digits = String(negative ? -units : units).padStart(decimals + 1, "0");
  const point = digits.length - decimals;
  const whole = `${grouped(digits.slice(0, point))}${decimals ? `.${digits.slice(point)}` : ""}`;
  const { text, more } = brief ? cut(whole) : { text: whole, more: false };
  const name = unit === "token" ? (symbol ?? "tokens") : unit;
  const sign = negative ? "−" : signed && units > 0n ? "+" : "";
  const flow = negative ? "out" : signed && units > 0n ? "in" : undefined;
  return (
    <span
      data-testid="amount"
      data-flow={flow}
      className={classes}
      {...(brief && { title: unit === "USD" ? `$${whole}` : `${whole} ${name}` })}
    >
      {sign}
      {unit === "USD" ? `$${text}` : text}
      {more && <span className={styles.more}>…</span>}
      {unit !== "USD" && <span className={styles.unit}>{` ${name}`}</span>}
    </span>
  );
}
