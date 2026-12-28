import styles from "./Kbd.module.css";

export type KbdProps = {
  /** The keys pressed together, as the keybindings name them: `["Mod", "Shift", "F"]`. */
  keys: readonly string[];
};

const shown: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Enter: "↵",
  Escape: "Esc",
};
const mac: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧" };

const onMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** What a key is called on this machine's keyboard. */
const nameOf = (key: string) =>
  (onMac() && mac[key]) || shown[key] || (key === "Mod" ? "Ctrl" : key);

/** Keys that do what stands beside them, one chip a key. */
export function Kbd({ keys }: KbdProps) {
  return (
    <span data-testid="kbd" className={styles.root}>
      {keys.map((key) => (
        <kbd key={key} className={styles.key}>
          {nameOf(key)}
        </kbd>
      ))}
    </span>
  );
}
