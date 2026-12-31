import "@burn/tokens/fonts.css";
import "@burn/tokens/tokens.css";
import "@burn/themes/skins/dockview.css";
import type { ItemViewProps } from "@burn/shell";
import { ThemeProvider } from "@burn/themes";
import { App, type AppProps, loadFolderCase } from "@burn/web";
import { Channel, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createContext, StrictMode, useContext, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { type ChainReader, type Progress, ReadWallet } from "./ReadWallet";
import { TauriFolderSource } from "./TauriFolderSource";

/** What the Rust side says of a folder. Where it is stays there. */
interface Folder {
  id: string;
  name: string;
}

const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");

/** Another case is another start: nothing of the last one is left on the page. */
async function pick() {
  if (await invoke<Folder | null>("pick_case")) window.location.reload();
}

/** The Rust side reads the chain and keeps the RPC URL (ADR-058). */
const chain: ChainReader = {
  endpoint: () => invoke("endpoint"),
  giveEndpoint: (url) => invoke("use_endpoint", { url }),
  forgetEndpoint: () => invoke("forget_endpoint"),
  read: (ask, onProgress) =>
    invoke("read_chain", { ask, onProgress: new Channel<Progress>(onProgress) }),
  stop: () => invoke("stop_reading"),
  open: async () => {
    await invoke("open_read");
    window.location.reload();
  },
};

/** The open case's name, when it is a folder: a wallet can be added to it. */
const OpenCase = createContext<string | undefined>(undefined);

/** The tab that reads a wallet. */
function Reader({ close }: ItemViewProps) {
  const openCase = useContext(OpenCase);
  return <ReadWallet chain={chain} onClose={close} {...(openCase !== undefined && { openCase })} />;
}

/** The folder that was open last, or the sample case before there is one. */
async function lastCase(): Promise<AppProps> {
  try {
    const folder = await invoke<Folder | null>("last_case");
    if (!folder) return {};
    const source = new TauriFolderSource(invoke);
    return {
      name: `folder/${folder.id}`,
      title: folder.name,
      load: () => loadFolderCase(source),
    };
  } catch (reason) {
    // Its folder is gone: said in the views, with the way to another beside the title.
    return {
      name: "folder/none",
      load: () => Promise.reject(new Error(String(reason))),
    };
  }
}

/** The window has no bar of its own: the TitleBar moves it, and has its buttons (BW-08-03). */
function DesktopApp(props: AppProps) {
  const [maximised, setMaximised] = useState(false);
  useEffect(() => {
    const look = () => void getCurrentWindow().isMaximized().then(setMaximised);
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, []);
  const controls = useMemo(
    () => ({
      maximised,
      onMinimise: () => void getCurrentWindow().minimize(),
      onMaximise: () => void getCurrentWindow().toggleMaximize(),
      onClose: () => void getCurrentWindow().close(),
      // Anywhere on the bar but its buttons. Pressed twice, it fills the screen or goes back.
      drag: { "data-tauri-drag-region": "deep" },
    }),
    [maximised],
  );
  return <App {...props} onOpenCase={pick} reader={Reader} controls={controls} />;
}

void lastCase().then((props) =>
  createRoot(root).render(
    <StrictMode>
      <ThemeProvider>
        <OpenCase.Provider value={props.title}>
          <DesktopApp {...props} />
        </OpenCase.Provider>
      </ThemeProvider>
    </StrictMode>,
  ),
);
