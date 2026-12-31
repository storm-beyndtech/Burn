import { useTheme } from "@burn/themes";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityBar } from "./chrome/ActivityBar";
import { StatusBar } from "./chrome/StatusBar";
import { TitleBar, type WindowControls } from "./chrome/TitleBar";
import { type Items, type ItemViewer, placeholders, Workspace } from "./chrome/Workspace";
import { layoutCommands } from "./commands/layout";
import { themeCommands } from "./commands/theme";
import type { ContextKeys } from "./context-keys";
import styles from "./Frame.module.css";
import type { FileList } from "./files/useEntries";
import { bindKeys, defaultKeybindings } from "./keybindings";
import { createLayout } from "./layout/layout";
import { useMobileLayout } from "./layout/mobile";
import { viewState } from "./layout/view-state";
import { Palette, type PaletteMode } from "./palette/Palette";
import { createCommandsRegistry } from "./registries/commands";
import type { OpenableItem } from "./registries/openers";
import type { ViewsRegistry } from "./registries/views";
import { askedKey } from "./views/Search";

export interface FrameProps {
  /** The views the Workspace renders; a placeholder for each view in the default arrangement by default. */
  views?: ViewsRegistry;
  /** What opens an item of the case in a tab. */
  viewers?: readonly ItemViewer[];
  /** Something is selected that the right side can show. Without it the right side isn't there. */
  detail?: boolean;
  /** The case: its layout is kept under this name, and comes back with it. */
  name?: string;
  /** What the case calls itself, for the TitleBar. */
  title?: string;
  /** The case's files, for the palette to find; null while the case loads. */
  files?: FileList | null;
  /** Has the user pick another case. Without it nothing offers to. */
  onOpenCase?: () => void;
  /** The tab that reads a wallet off the chain, which one of `viewers` draws. Without it nothing offers to. */
  reader?: OpenableItem;
  /** The window's own buttons, for a desktop window without a bar of its own. */
  controls?: WindowControls;
}

const SEARCH = "search";
const FIND = "palette.files";
const OPEN = "case.open";
const READ = "case.read";
const keysFor = (id: string) =>
  defaultKeybindings.find(({ command }) => command === id)?.key.split("+") ?? [];

/**
 * The fixed frame: the TitleBar over the ActivityBar and the Workspace, over the StatusBar
 * (08-guardrails, "The frame"), and the one palette. Under `bp-mobile` it carries
 * `data-layout="mobile"`, which the bars read (BW-02-10).
 */
export function Frame({
  views = placeholders,
  viewers,
  detail = false,
  name,
  title,
  files = null,
  onOpenCase,
  reader,
  controls,
}: FrameProps = {}) {
  const mobile = useMobileLayout();
  const [layout] = useState(createLayout);
  // Ctrl+Alt+B puts the right side away, and it stays away while things are picked, until the keys
  // bring it back. Nothing selected, nothing to show: they never open an empty pane.
  const [away, setAway] = useState(false);
  const selected = useRef(detail);
  selected.current = detail;
  const toggleDetail = useCallback(() => {
    if (selected.current) setAway((was) => !was);
  }, []);
  const [palette, setPalette] = useState<PaletteMode | null>(null);
  const [items, setItems] = useState<Items>();
  const opened = useRef(items);
  opened.current = items;
  const readWallet = useCallback(() => {
    if (reader) opened.current?.open(reader, { pin: true });
  }, [reader]);
  const { themes, setTheme } = useTheme();
  const onPhone = useRef(mobile);
  onPhone.current = mobile;
  const theme = useTheme().theme.id;
  const worn = useRef(theme);
  worn.current = theme;
  const context = useCallback<ContextKeys>(
    (key) => {
      const { places, canUndo, canRedo, full } = layout.getState();
      if (key.startsWith("view.")) return places[key.slice("view.".length)] ?? "hidden";
      const now = { canUndo, canRedo, full, hasSelection: selected.current };
      if (key in now) return now[key as keyof typeof now];
      if (key === "mobile") return onPhone.current;
      return key === "theme" ? worn.current : undefined;
    },
    [layout],
  );
  /** Brings the Search view and puts the keys in its field. */
  const searchCase = useCallback(() => {
    const key = askedKey(views.get(SEARCH)?.stateKey ?? SEARCH);
    layout.show(SEARCH);
    viewState.set(key, (viewState.get<number>(key) ?? 0) + 1);
  }, [layout, views]);
  const press = useCallback(
    (id: string) => {
      if (id === SEARCH && layout.getState().places[id] !== "shown") searchCase();
      else layout.press(id);
    },
    [layout, searchCase],
  );
  const commands = useMemo(
    () =>
      createCommandsRegistry([
        {
          id: FIND,
          title: "Go to file",
          category: "Go",
          icon: "open-file",
          run: () => setPalette("files"),
        },
        ...(views.get(SEARCH)
          ? [
              {
                id: "search.case",
                title: "Search every file",
                category: "Go",
                icon: SEARCH,
                run: searchCase,
              } as const,
            ]
          : []),
        {
          id: "palette.commands",
          title: "Show every command",
          category: "Go",
          inPalette: false,
          run: () => setPalette("commands"),
        },
        ...(onOpenCase
          ? [
              {
                id: OPEN,
                title: "Open a case folder",
                category: "Go",
                icon: "folder-open",
                run: onOpenCase,
              } as const,
            ]
          : []),
        ...(reader
          ? [
              {
                id: READ,
                title: "Read a wallet",
                category: "Go",
                icon: "wallet",
                run: readWallet,
              } as const,
            ]
          : []),
        // Showing the search is searching: one command, and not two.
        ...layoutCommands(layout, views.list()).filter(({ id }) => id !== `view.show.${SEARCH}`),
        {
          id: "view.toggle.inspector",
          title: "Show or hide the Inspector",
          category: "View",
          icon: "info",
          when: "hasSelection",
          run: toggleDetail,
        },
        ...themeCommands(themes, setTheme),
      ]),
    [layout, views, toggleDetail, searchCase, themes, setTheme, onOpenCase, reader, readWallet],
  );
  useEffect(() => {
    const unbind = bindKeys(commands, defaultKeybindings, window, context);
    // Escape leaves the full screen, unless something nearer had a use for it.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && layout.getState().full)
        layout.toggleFull();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      unbind();
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [layout, commands, context]);
  return (
    <div className={styles.root} data-testid="frame" data-layout={mobile ? "mobile" : undefined}>
      <TitleBar
        kbd={keysFor(FIND)}
        onFind={() => setPalette("files")}
        {...(title !== undefined && { title })}
        {...(onOpenCase && { open: { kbd: keysFor(OPEN), onOpen: onOpenCase } })}
        {...(reader && { read: { kbd: keysFor(READ), onRead: readWallet } })}
        {...(controls && { controls })}
      />
      <ActivityBar layout={layout} views={views} mobile={mobile} onPress={press} />
      <Workspace
        key={name}
        layout={layout}
        views={views}
        detail={detail}
        away={away}
        onItems={setItems}
        {...(viewers && { viewers })}
        {...(name !== undefined && { name })}
      />
      <StatusBar />
      <Palette
        key={`palette/${name}`}
        mode={palette}
        onModeChange={setPalette}
        commands={commands.list()}
        bindings={defaultKeybindings}
        context={context}
        files={files}
        shown={items?.shown?.type === "file" ? items.shown.id : undefined}
        onOpenFile={(item) => items?.open(item, { pin: true })}
      />
    </div>
  );
}
