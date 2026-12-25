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

/** An exact amount: every decimal its unit has, never rounded. */
export function Amount({
  value,
  unit,
  decimals = DECIMALS[unit],
  signed = false,
  className,
}: AmountProps) {
  const classes = [styles.root, className].filter(Boolean).join(" ");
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
  const text = `${grouped(digits.slice(0, point))}${decimals ? `.${digits.slice(point)}` : ""}`;
  const sign = negative ? "−" : signed && units > 0n ? "+" : "";
  const flow = negative ? "out" : signed && units > 0n ? "in" : undefined;
  return (
    <span data-testid="amount" data-flow={flow} className={classes}>
      {sign}
      {unit === "USD" ? `$${text}` : text}
      {unit !== "USD" && (
        <span className={styles.unit}>{` ${unit === "token" ? "tokens" : unit}`}</span>
      )}
    </span>
  );
}
