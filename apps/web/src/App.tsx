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
}

export function App({ load = loadSampleCase, name }: AppProps) {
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
        <CaseFrame views={views} {...(name !== undefined && { name })} />
      </TooltipProvider>
    </CaseContext.Provider>
  );
}
