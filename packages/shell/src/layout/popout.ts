// BW-07-16: a view in a window of its own. It stays part of this page, so the selection, the clock
// and the case are the same ones; the colours are copied over and follow the theme.
import type { Dock, DockPanel } from "./dock";

/** The empty page the window opens on: it has to come from the app's own address. */
export const POPOUT_URL = "/popout.html";

/** Keeps the root element of another window dressed as this one's. Returns what stops it. */
export function followTheme(from: HTMLElement, to: HTMLElement): () => void {
  const copy = () => {
    for (const { name, value } of [...from.attributes]) to.setAttribute(name, value);
  };
  copy();
  const watch = new MutationObserver(copy);
  watch.observe(from, { attributes: true });
  return () => watch.disconnect();
}

/** Opens the panel's own window, its page dressed with `className`. False when the browser refused it. */
export async function popOut(dock: Dock, panel: DockPanel, className: string): Promise<boolean> {
  let stop = () => {};
  let page: Window | undefined;
  const opened = await dock.addPopoutGroup(panel, {
    popoutUrl: POPOUT_URL,
    onDidOpen: ({ window: own }: { window: Window }) => {
      page = own;
      // The window is told of before its page is there.
      own.addEventListener("load", () => {
        own.document.body.className = className;
        stop = followTheme(document.documentElement, own.document.documentElement);
      });
    },
    onWillClose: () => stop(),
  });
  if (opened && page) page.document.title = `${panel.title ?? panel.id} · Burn`;
  return opened;
}
