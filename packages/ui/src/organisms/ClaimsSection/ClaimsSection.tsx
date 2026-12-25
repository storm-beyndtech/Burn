import { useId, useState } from "react";
import { Badge } from "../../atoms/Badge";
import type { StatedConfidence } from "../../atoms/Confidence";
import { type EvidenceKind, EvidenceTag } from "../../atoms/EvidenceTag";
import { Text } from "../../atoms/Text";
import { type ClaimReceipt, ClaimRow } from "../../molecules/ClaimRow";
import { EmptyState } from "../../molecules/EmptyState";
import { ErrorState } from "../../molecules/ErrorState";
import { LoadingState } from "../../molecules/LoadingState";
import { SectionHeader } from "../../molecules/SectionHeader";
import styles from "./ClaimsSection.module.css";

export type Claim = {
  id: string;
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
  /** Opens a claim where the case makes it. */
  onOpen: (claim: Claim) => void;
  onOpenReceipt: (receipt: ClaimReceipt, claim: Claim) => void;
  loading?: boolean;
  /** Why the claims couldn't be read, word for word. */
  error?: string;
  /** Tries again after an error. Leave it out when trying again can't help. */
  onRetry?: () => void;
  className?: string;
};

/** What was seen, then what was worked out from it, then what is only guessed. */
const TIERS: readonly EvidenceKind[] = ["observed", "derived", "hypothesis"];

type TierProps = Pick<ClaimsSectionProps, "claims" | "onOpen" | "onOpenReceipt"> & {
  tier: EvidenceKind;
};

function Tier({ tier, claims, onOpen, onOpenReceipt }: TierProps) {
  const headingId = useId();
  return (
    <div className={styles.tier} data-testid="claims-tier" data-tier={tier}>
      <h4 id={headingId} className={styles.heading}>
        <EvidenceTag kind={tier} />
        <Badge>{claims.length}</Badge>
      </h4>
      {claims.length === 0 ? (
        <Text as="p" size="sm" tone="muted" className={styles.none as string}>
          None
        </Text>
      ) : (
        <ul className={styles.list} aria-labelledby={headingId}>
          {claims.map((claim) => (
            <li key={claim.id}>
              <ClaimRow
                text={claim.text}
                tier={tier}
                confidence={claim.confidence}
                receipts={claim.receipts}
                onOpen={() => onOpen(claim)}
                onOpenReceipt={(receipt) => onOpenReceipt(receipt, claim)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the case claims about the selection. The three tiers are never in one list. */
export function ClaimsSection({
  claims,
  onOpen,
  onOpenReceipt,
  loading = false,
  error,
  onRetry,
  className,
}: ClaimsSectionProps) {
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  const listed = error === undefined && !loading;

  // All three show once there is a claim: that nothing was observed is worth seeing.
  let body = (
    <>
      {TIERS.map((tier) => (
        <Tier
          key={tier}
          tier={tier}
          claims={claims.filter((claim) => claim.tier === tier)}
          onOpen={onOpen}
          onOpenReceipt={onOpenReceipt}
        />
      ))}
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
  } else if (claims.length === 0) {
    body = (
      <EmptyState
        icon="observation"
        title="No claims"
        body="The case claims nothing about this yet."
      />
    );
  }

  return (
    <section
      data-testid="claims-section"
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <SectionHeader
        title="Claims"
        {...(listed && { count: claims.length })}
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
