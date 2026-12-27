import { useId, useState } from "react";
import { Button } from "../../atoms/Button";
import type { StatedConfidence } from "../../atoms/Confidence";
import { type EvidenceKind, EvidenceTag } from "../../atoms/EvidenceTag";
import { type ClaimReceipt, ClaimRow } from "../../molecules/ClaimRow";
import { ErrorState } from "../../molecules/ErrorState";
import { LoadingState } from "../../molecules/LoadingState";
import { SectionHeader } from "../../molecules/SectionHeader";
import { useCapped } from "../useCapped";
import styles from "./ClaimsSection.module.css";

export type Claim = {
  id: string;
  /** What the case calls it, when it has a name. */
  name?: string;
  /** The claim, in the case's own words. */
  text: string;
  tier: EvidenceKind;
  /** From 0 to 1, or the case's word; null when it doesn't say. */
  confidence: StatedConfidence | null;
  receipts: readonly ClaimReceipt[];
};

export type ClaimsSectionProps = {
  /** In the case's order. Each is shown under its own tier, whatever order they come in. */
  claims: readonly Claim[];
  /** Opens a claim, where its receipts are. */
  onOpen: (claim: Claim) => void;
  loading?: boolean;
  /** Why the claims couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  title?: string;
  className?: string;
};

/** What was seen, then what was worked out from it, then what is only guessed. */
const TIERS: readonly EvidenceKind[] = ["observed", "derived", "hypothesis"];

/** How many claims of a tier are listed at first. */
const CAP = 4;

type TierProps = Pick<ClaimsSectionProps, "claims" | "onOpen"> & {
  tier: EvidenceKind;
};

function Tier({ tier, claims, onOpen }: TierProps) {
  const headingId = useId();
  const { shown, left, next, more } = useCapped(claims, CAP);
  const bare = claims.length > 1 && claims.every((claim) => claim.receipts.length === 0);
  return (
    <div className={styles.tier} data-testid="claims-tier" data-tier={tier}>
      <h4 id={headingId} className={styles.heading}>
        <EvidenceTag kind={tier} />
        {bare && <span className={styles.bare}>no receipts</span>}
        <span className={styles.count}>{claims.length}</span>
      </h4>
      <ul className={styles.list} aria-labelledby={headingId}>
        {shown.map((claim) => (
          <li key={claim.id}>
            <ClaimRow
              text={claim.text}
              {...(claim.name !== undefined && { name: claim.name })}
              tier={tier}
              confidence={claim.confidence}
              receipts={claim.receipts}
              gapSaid={bare}
              onOpen={() => onOpen(claim)}
            />
          </li>
        ))}
      </ul>
      {left > 0 && (
        <Button variant="ghost" onClick={more} className={styles.more as string}>
          {`Show ${next} more`}
        </Button>
      )}
    </div>
  );
}

/** What the case claims about the selection. The three tiers are never in one list. Nothing claimed, nothing drawn. */
export function ClaimsSection({
  claims,
  onOpen,
  loading = false,
  error,
  onRetry,
  title = "Claims",
  className,
}: ClaimsSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  const listed = error === undefined && !loading;

  if (listed && claims.length === 0) return null;

  // One group a tier.
  let body = (
    <>
      {TIERS.map((tier) => {
        const own = claims.filter((claim) => claim.tier === tier);
        return own.length > 0 && <Tier key={tier} tier={tier} claims={own} onOpen={onOpen} />;
      })}
    </>
  );
  if (error !== undefined) {
    body = (
      <ErrorState
        title="The claims couldn't be read"
        detail={error}
        {...(onRetry && { onRetry })}
      />
    );
  } else if (loading) {
    body = <LoadingState rows={3} label="Loading claims" />;
  }

  return (
    <section
      data-testid="claims-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title={title}
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        controls={bodyId}
      />
      <div id={bodyId} className={styles.body} hidden={collapsed}>
        {body}
      </div>
    </section>
  );
}
