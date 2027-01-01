/** Marks the part of the page that is being read, in the list beside it. */
export function following(page: Document) {
  const links = [...page.querySelectorAll<HTMLAnchorElement>(".here a")];
  const parts = links.flatMap((link) => {
    const part = page.getElementById(link.hash.slice(1));
    return part ? [{ link, part }] : [];
  });
  if (parts.length === 0) return;
  const mark = () => {
    const line = innerHeight / 4;
    const atEnd = innerHeight + scrollY >= page.documentElement.scrollHeight - 2;
    const read = atEnd
      ? parts.at(-1)
      : (parts.findLast(({ part }) => part.getBoundingClientRect().top <= line) ?? parts[0]);
    for (const { link } of parts)
      if (link === read?.link) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
  };
  addEventListener("scroll", mark, { passive: true });
  mark();
}
