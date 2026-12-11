// BW-03-04: switches themes by rewriting the colour variables on the root element, so nothing
// remounts (07-themes, "How switching works"). The first run follows the OS preference until a
// theme is chosen; the choice is saved and shared with every window of the app.
import {
  createContext,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { builtinThemes, defaultThemes } from "../builtins";
import { applyTheme, type ThemeTarget } from "../load";
import type { Theme } from "../schema";

/** Where the chosen theme's id is saved. */
export const themeStorageKey = "burn.theme";

export interface ThemeContextValue {
  /** The theme on screen. */
  theme: Theme;
  /** The themes a person can choose from. */
  themes: readonly Theme[];
  /** Switches to a theme by id and saves the choice. */
  setTheme(id: string): void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export interface ThemeProviderProps {
  children: ReactNode;
  /** Defaults to the built-in themes. */
  themes?: readonly Theme[];
  /** Defaults to `document.documentElement`. */
  target?: ThemeTarget;
}

const lightQuery = "(prefers-color-scheme: light)";
const mediaList = () =>
  typeof window.matchMedia === "function" ? window.matchMedia(lightQuery) : undefined;

function subscribeToPreference(onChange: () => void) {
  const list = mediaList();
  list?.addEventListener("change", onChange);
  return () => list?.removeEventListener("change", onChange);
}

const prefersLight = () => mediaList()?.matches ?? false;

function readChoice() {
  try {
    return window.localStorage.getItem(themeStorageKey) ?? undefined;
  } catch {
    return undefined; // storage can be off; the OS preference still applies
  }
}

function saveChoice(id: string) {
  try {
    window.localStorage.setItem(themeStorageKey, id);
  } catch {
    // the switch still happens; it just won't be remembered
  }
}

export function ThemeProvider({ children, themes = builtinThemes, target }: ThemeProviderProps) {
  const [chosen, setChosen] = useState(readChoice);
  const light = useSyncExternalStore(subscribeToPreference, prefersLight, () => false);
  const byId = useCallback((id?: string) => themes.find((theme) => theme.id === id), [themes]);
  const theme =
    byId(chosen) ?? byId(defaultThemes[light ? "light" : "dark"]) ?? (themes[0] as Theme);

  // Another window (a popped-out view) chose a theme: follow it.
  useLayoutEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === themeStorageKey && byId(event.newValue ?? undefined)) {
        setChosen(event.newValue ?? undefined);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [byId]);

  // Before paint, so the new colours and the commit land in the same frame.
  useLayoutEffect(() => {
    applyTheme(theme, target ?? document.documentElement);
    window.dispatchEvent(
      new CustomEvent("themechange", { detail: { id: theme.id, polarity: theme.polarity } }),
    );
  }, [theme, target]);

  const setTheme = useCallback(
    (id: string) => {
      if (!byId(id)) throw new Error(`Unknown theme: ${id}`);
      setChosen(id);
      saveChoice(id);
    },
    [byId],
  );

  const value = useMemo(() => ({ theme, themes, setTheme }), [theme, themes, setTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
