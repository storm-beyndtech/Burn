const DAY = 86_400_000;
const RUN = 1850;

/** A moment in UTC, with its day when the clock spans more than one. */
export function moment(at: number, dated: boolean): string {
  const time = new Date(at).toISOString().slice(11, 19);
  if (!dated) return time;
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return `${day.format(at)} ${time}`;
}

export const elapsed = (span: number) =>
  span < DAY / 24 ? `${Math.floor(span / 1000)} s` : `${(span / (DAY / 24)).toFixed(2)} h`;

/** Counts from the first moment to the last when the clock comes into view. The page holds the
    recorded times from the start, so nothing is lost without this. */
export function counting(page: Document) {
  const clock = page.querySelector<HTMLElement>("[data-clock]");
  const span = clock?.querySelector<HTMLElement>("[data-elapsed]");
  const last = clock?.querySelector<HTMLElement>("time:last-of-type");
  if (!clock || !span || !last || !("IntersectionObserver" in globalThis)) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const dated = "dated" in clock.dataset;
  const [from, to] = [Number(clock.dataset.from), Number(clock.dataset.to)];
  let frame = 0;
  let played = false;

  const show = (at: number) => {
    span.textContent = elapsed(at - from);
    last.textContent = moment(at, dated);
  };
  const settle = () => {
    cancelAnimationFrame(frame);
    show(to);
  };
  const count = () => {
    let begun: number | undefined;
    const step = (now: number) => {
      begun ??= now;
      const part = Math.min((now - begun) / RUN, 1);
      show(from + (to - from) * part);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  new IntersectionObserver(
    (entries) => {
      const seen = entries.at(-1);
      if (!seen?.isIntersecting) {
        played = false;
        settle();
      } else if (!played && !still.matches && seen.intersectionRatio >= 0.5) {
        played = true;
        count();
      }
    },
    { threshold: [0, 0.5] },
  ).observe(clock);
  still.addEventListener("change", () => still.matches && settle());
}
