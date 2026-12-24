import { MiddleTruncate } from "../../atoms/MiddleTruncate";
import { Mono } from "../../atoms/Mono";
import { Tooltip } from "../../atoms/Tooltip";
import styles from "./Address.module.css";

export type AddressKind = "wallet" | "token" | "program" | "tx";

export type AddressProps = {
  /** The whole address or signature. Empty shows that there is none. */
  value: string;
  /** What it is, said in the tooltip. A `tx` is a signature; the rest are addresses. */
  kind?: AddressKind;
  /** How many characters to show before the ellipsis. */
  head?: number;
  /** How many characters to show after it. */
  tail?: number;
  className?: string;
};

const words: Record<AddressKind, string> = {
  wallet: "Wallet",
  token: "Token",
  program: "Program",
  tx: "Transaction",
};

/** An on-chain address or signature, shortened to its ends. The page and the tooltip hold it whole. */
export function Address({ value, kind, head = 4, tail = 4, className }: AddressProps) {
  const classes = [styles.root, className].filter(Boolean).join(" ");
  if (value.trim() === "") {
    return (
      <Mono size="sm" tone="faint" data-testid="address" data-empty="" className={classes}>
        {kind === "tx" ? "no signature" : "no address"}
      </Mono>
    );
  }
  return (
    <Tooltip
      content={
        <span className={styles.full}>
          {kind && `${words[kind]} `}
          <Mono size="sm">{value}</Mono>
        </span>
      }
    >
      <Mono size="sm" data-testid="address" data-kind={kind} className={classes}>
        <MiddleTruncate value={value} head={head} tail={tail} />
      </Mono>
    </Tooltip>
  );
}
