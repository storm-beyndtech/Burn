import { Frame } from "@burn/shell";
import { TooltipProvider } from "@burn/ui";
import { useEffect, useState } from "react";
import { type LoadedCase, loadSampleCase } from "./case";
import { CaseContext, type CaseState, caseViews } from "./views";

const views = caseViews();

export interface AppProps {
  /** Opens the case the views show; the sample case, built in a worker, by default. */
  load?: () => Promise<LoadedCase>;
}

export function App({ load = loadSampleCase }: AppProps) {
  const [open, setOpen] = useState<CaseState>({ status: "loading" });
  useEffect(() => {
    let current = true;
    setOpen({ status: "loading" });
    load().then(
      (loaded) => current && setOpen({ status: "ready", ...loaded }),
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
        <Frame views={views} />
      </TooltipProvider>
    </CaseContext.Provider>
  );
}
