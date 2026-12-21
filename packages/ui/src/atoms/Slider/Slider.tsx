import * as RadixSlider from "@radix-ui/react-slider";
import { useEffect, useState } from "react";
import styles from "./Slider.module.css";

type SliderValue = number | [number, number];

export type SliderProps<V extends SliderValue = SliderValue> = {
  /** One number for a single thumb, a pair for a range. */
  value: V;
  min: number;
  max: number;
  step?: number;
  onChange: (value: V) => void;
  /** Shown beside the track, and the thumbs' accessible name. */
  label: string;
  /** How a value reads; two decimals by default. */
  format?: (value: number) => string;
  disabled?: boolean;
  className?: string;
};

const twoPlaces = (value: number) => value.toFixed(2);

/** A Radix slider, single or range, for the confidence and time filters. Values read in Mono. */
export function Slider<V extends SliderValue>({
  value,
  min,
  max,
  step = 0.01,
  onChange,
  label,
  format = twoPlaces,
  disabled = false,
  className,
}: SliderProps<V>) {
  const range = Array.isArray(value);
  const values = range ? [...value] : [value as number];
  // Active while a thumb is moved: from a pointer press to its release, or while a key is down.
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    const release = () => setActive(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [active]);

  const change = (next: number[]) => {
    const [low = min, high = max] = next;
    onChange((range ? [low, high] : low) as V);
  };

  return (
    <div
      data-testid="slider"
      data-disabled={disabled ? "" : undefined}
      className={[styles.root, className].filter(Boolean).join(" ")}
    >
      <span className={styles.label}>{label}</span>
      <RadixSlider.Root
        className={styles.control}
        value={values}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        minStepsBetweenThumbs={0}
        onValueChange={change}
        onPointerDownCapture={() => disabled || setActive(true)}
        onKeyDown={() => disabled || setActive(true)}
        onKeyUp={() => setActive(false)}
        onBlur={() => setActive(false)}
        data-active={active ? "" : undefined}
      >
        <RadixSlider.Track className={styles.track}>
          <RadixSlider.Range className={styles.range} />
        </RadixSlider.Track>
        {values.map((_, index) => (
          <RadixSlider.Thumb
            // The thumbs are fixed: one, or low and high.
            // biome-ignore lint/suspicious/noArrayIndexKey: a thumb's place is its identity
            key={index}
            className={styles.thumb}
            aria-label={range ? `${label} ${index === 0 ? "from" : "to"}` : label}
          />
        ))}
      </RadixSlider.Root>
      <span className={styles.value} data-testid="slider-value">
        {values.map(format).join(" – ")}
      </span>
    </div>
  );
}
