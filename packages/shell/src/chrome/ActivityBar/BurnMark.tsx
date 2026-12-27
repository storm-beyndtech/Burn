import styles from "./BurnMark.module.css";

/**
 * Burn, at the foot of the bar, as in the replay (BW-07-33, docs/intake/burn-mark.md): it leans in,
 * narrows its eyes and draws on its pipe, over and over. It says nothing the case doesn't, so it has
 * no name and takes no click.
 */
export function BurnMark() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="-2 -4 122 108"
      className={styles.root}
      fill="none"
      strokeLinejoin="round"
      aria-hidden
      focusable={false}
      data-testid="burn-mark"
    >
      <path className={styles.feet} d="M31 77l16 1-3 15H31ZM60 78l16-1-3 16H60Z" />
      <g className={styles.head}>
        <path
          className={styles.horns}
          strokeWidth="2.4"
          d="M26 43Q9 38 13 9Q19 24 32 24L42 34M71 37L78 25Q91 24 95 8Q101 36 84 43"
        />
      </g>
      <path
        className={styles.shell}
        d="M20 48L28 32Q36 26 52 27L68 27Q81 28 87 43L90 52L86 73Q77 85 54 85Q32 86 21 73Z"
      />
      <g className={styles.head}>
        <path className={styles.eyes} d="M28 48L51 53L48 60H33ZM61 53L81 46L77 58L62 60Z" />
        <path className={styles.mouth} strokeWidth="2.4" d="M35 70l12 4h17l8-4" />
        <g className={styles.pipe}>
          <path
            className={styles.stem}
            strokeWidth="5"
            strokeLinecap="round"
            d="M64 72c10-4 12 1 17 8 3 4 8 5 15 0"
          />
          <path className={styles.shine} strokeWidth="1.4" d="M66 71c9-3 11 2 15 7" />
          <path
            className={styles.bowl}
            strokeWidth="1.6"
            d="M87 74q3 2 6 0l-1-7q4 3 15-1l2 10c1 7-3 12-10 13-7 1-12-3-15-8Z"
          />
          <g transform="rotate(-7 99.5 67)">
            <ellipse className={styles.rim} strokeWidth="1.8" cx="99.5" cy="67" rx="7.6" ry="3.1" />
            <ellipse className={styles.ember} cx="99.5" cy="67" rx="6.2" ry="2.3" />
          </g>
        </g>
        <path className={styles.smoke} strokeWidth="1.5" d="M100 61q4-5 0-9t2-8" />
      </g>
    </svg>
  );
}
