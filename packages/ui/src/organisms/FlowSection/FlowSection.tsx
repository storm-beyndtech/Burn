import type { ColorToken } from "@burn/tokens";
import { type CSSProperties, useId, useState } from "react";
import { Amount } from "../../atoms/Amount";
import { Button } from "../../atoms/Button";
import { MiddleTruncate } from "../../atoms/MiddleTruncate";
import { tokenVar } from "../../atoms/Swatch";
import { VisuallyHidden } from "../../atoms/VisuallyHidden";
import { SectionHeader } from "../../molecules/SectionHeader";
import { useCapped } from "../useCapped";
import styles from "./FlowSection.module.css";

/** A whole number of an asset's smallest unit. `symbol` names a token. */
export type FlowAmount = { units: bigint; decimals: number; symbol: string };

export type FlowFigure = {
  label: string;
  /** Which way the money went; the bar and the arrow take its colour. */
  flow: "in" | "out" | "through";
  /** Null when no amount can be added up. */
  total: FlowAmount | null;
  /** What it is made of: `12 transfers`. */
  detail: string;
  /** From 0 to 1, against the largest of the figures; null when they can't be compared. */
  share: number | null;
};

export type FlowParty = {
  id: string;
  /** Its name, or its address when the case gives it none. */
  name: string;
  /** The name is an address, to shorten. */
  address?: boolean;
  /** Its job, in the colour the map gives it. */
  job?: { label: string; token: ColorToken };
  total?: FlowAmount | null;
  /** How many transfers; said when there is more than one. */
  transfers?: number;
};

export type FlowList = { title: string; parties: readonly FlowParty[] };

export type FlowSectionProps = {
  figures: readonly FlowFigure[];
  /** One list a direction, largest first. An empty one isn't drawn. */
  lists: readonly FlowList[];
  onOpen: (party: FlowParty) => void;
  /** The party pointed at or focused, so other views can light it; null when it is left. */
  onPoint?: (party: FlowParty | null) => void;
  className?: string;
};

const CAP = 5;

const Money = ({ units, decimals, symbol }: FlowAmount) => (
  <Amount value={units} unit="token" decimals={decimals} symbol={symbol} brief />
);

function Parties({
  title,
  parties,
  onOpen,
  onPoint,
}: FlowList & Pick<FlowSectionProps, "onOpen" | "onPoint">) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  const { shown, left, next, more } = useCapped(parties, CAP);
  return (
    <section className={styles.list} data-testid="flow-list">
      <SectionHeader
        title={title}
        count={parties.length}
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        controls={bodyId}
      />
      <div id={bodyId} hidden={collapsed}>
        <ul className={styles.parties}>
          {shown.map((party) => (
            <li key={party.id}>
              <button
                type="button"
                className={styles.party}
                data-testid="flow-party"
                onClick={() => onOpen(party)}
                onPointerEnter={() => onPoint?.(party)}
                onPointerLeave={() => onPoint?.(null)}
                onFocus={() => onPoint?.(party)}
                onBlur={() => onPoint?.(null)}
              >
                <span
                  className={styles.dot}
                  aria-hidden="true"
                  style={{ "--dot": tokenVar(party.job?.token ?? "mapNode") } as CSSProperties}
                />
                <span className={party.address ? styles.address : styles.name}>
                  {party.address ? <MiddleTruncate value={party.name} /> : party.name}
                </span>
                {party.job && <VisuallyHidden>{`, ${party.job.label}, `}</VisuallyHidden>}
                <span className={styles.end}>
                  {party.transfers !== undefined && party.transfers > 1 && (
                    <span
                      className={styles.times}
                    >{`${party.transfers.toLocaleString("en-US")}×`}</span>
                  )}
                  {party.total && <Money {...party.total} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {left > 0 && (
          <Button variant="ghost" size="md" className={styles.more as string} onClick={more}>
            {`Show ${next} more`}
          </Button>
        )}
      </div>
    </section>
  );
}

/** The money: what came in and what went out as two figures to compare, then with whom. */
export function FlowSection({ figures, lists, onOpen, onPoint, className }: FlowSectionProps) {
  return (
    <div data-testid="flow-section" className={[styles.root, className].filter(Boolean).join(" ")}>
      {figures.length > 0 && (
        <dl className={styles.figures}>
          {figures.map(({ label, flow, total, detail, share }) => (
            <div key={label} className={styles.figure} data-flow={flow} data-testid="flow-figure">
              <dt className={styles.label}>{label}</dt>
              <dd className={styles.value}>
                {total ? (
                  <Amount
                    value={total.units}
                    unit="token"
                    decimals={total.decimals}
                    symbol={total.symbol}
                    size="lg"
                    brief
                  />
                ) : (
                  <span className={styles.unsure}>Not certain</span>
                )}
                {/* Two sides of one asset to compare; one alone is only itself. */}
                {figures.length > 1 && share !== null && (
                  <span className={styles.bar} aria-hidden="true">
                    <span style={{ "--share": Math.max(share, 0.02) } as CSSProperties} />
                  </span>
                )}
                <span className={styles.detail}>{detail}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {lists
        .filter(({ parties }) => parties.length > 0)
        .map((list) => (
          <Parties key={list.title} {...list} onOpen={onOpen} {...(onPoint && { onPoint })} />
        ))}
    </div>
  );
}
