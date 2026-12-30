import type { WindowControls } from "@burn/shell";
import { TooltipProvider } from "@burn/ui";
import { selection } from "@burn/viz";
import { useEffect, useState } from "react";
import { type LoadedCase, loadSampleCase } from "./case";
import { CaseContext, CaseFrame, type CaseState, caseViews } from "./views";

const views = caseViews();

export interface AppProps {
  /** Opens the case the views show; the sample case, built in a worker, by default. */
  load?: () => Promise<LoadedCase>;
  /** What the case's layout is kept under. */
  name?: string;
  /** What it is called until its own first note says, or when none does. */
  title?: string;
  /** Has the user pick another case. Without it there is no way to ask: the browser has none yet. */
  onOpenCase?: () => void;
  /** The window's own buttons, for the desktop's window (BW-08-03). */
  controls?: WindowControls;
}

export function App({ load = loadSampleCase, name, title, onOpenCase, controls }: AppProps) {
  const [open, setOpen] = useState<CaseState>({ status: "loading" });
  useEffect(() => {
    let current = true;
    setOpen({ status: "loading" });
    load().then(
      (loaded) => {
        if (!current) return;
        if (loaded.start?.window) selection.getState().setTimeWindow(loaded.start.window);
        setOpen({ status: "ready", ...loaded });
      },
      (error: unknown) =>
        current &&
        setOpen({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        }),
    );
    return () => {
      current = false;
    };
  }, [load]);
  return (
    <CaseContext.Provider value={open}>
      <TooltipProvider>
        <CaseFrame
          views={views}
          {...(name !== undefined && { name })}
          {...(title !== undefined && { called: title })}
          {...(onOpenCase && { onOpenCase })}
          {...(controls && { controls })}
        />
      </TooltipProvider>
    </CaseContext.Provider>
  );
}
