// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { builtinThemes } from "../src/builtins";
import { ThemeProvider, themeStorageKey } from "../src/provider/ThemeProvider";
import { useTheme } from "../src/provider/useTheme";

const root = document.documentElement;
const color = (token: string) => root.style.getPropertyValue(`--${token}`);
const theme = (id: string) => builtinThemes.find((item) => item.id === id);

// A controllable `prefers-color-scheme: light`; jsdom has no matchMedia of its own.
let light = false;
const listeners = new Set<() => void>();
function setPreference(value: boolean) {
  light = value;
  for (const listener of listeners) listener();
}

beforeEach(() => {
  light = false;
  listeners.clear();
  window.localStorage.clear();
  root.removeAttribute("style");
  delete root.dataset.theme;
  delete root.dataset.polarity;
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query === "(prefers-color-scheme: light)" && light;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let mounts = 0;
function Probe() {
  const { theme: current, setTheme } = useTheme();
  useEffect(() => {
    mounts += 1;
  }, []);
  return (
    <button type="button" onClick={() => setTheme("rugburn-light")}>
      {current.id}
    </button>
  );
}

let switchTo: (id: string) => void = () => {};
function Grab() {
  switchTo = useTheme().setTheme;
  return null;
}

describe("ThemeProvider", () => {
  it("follows a dark OS preference with Burn Dark", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button").textContent).toBe("burn-dark");
    expect(color("surface-0")).toBe(theme("burn-dark")?.colors["surface-0"]);
    expect(root.dataset).toMatchObject({ theme: "burn-dark", polarity: "dark" });
  });

  it("follows a light OS preference with Rugburn Light, and its changes", () => {
    setPreference(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(root.dataset.polarity).toBe("light");
    expect(color("surface-2")).toBe(theme("rugburn-light")?.colors["surface-2"]);
    act(() => setPreference(false));
    expect(root.dataset.theme).toBe("burn-dark");
  });

  it("switches without remounting, saves the choice and stops following the OS", () => {
    mounts = 0;
    const changes: unknown[] = [];
    const onChange = (event: Event) => changes.push((event as CustomEvent).detail);
    window.addEventListener("themechange", onChange);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    act(() => screen.getByRole("button").click());
    window.removeEventListener("themechange", onChange);

    expect(root.dataset).toMatchObject({ theme: "rugburn-light", polarity: "light" });
    expect(color("text")).toBe(theme("rugburn-light")?.colors.text);
    expect(mounts).toBe(1);
    expect(window.localStorage.getItem(themeStorageKey)).toBe("rugburn-light");
    expect(changes.at(-1)).toEqual({ id: "rugburn-light", polarity: "light" });
    act(() => setPreference(false));
    expect(root.dataset.theme).toBe("rugburn-light");
  });

  it("starts from a saved choice over the OS preference", () => {
    window.localStorage.setItem(themeStorageKey, "rugburn-dark");
    setPreference(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(root.dataset.theme).toBe("rugburn-dark");
  });

  it("ignores a saved id that is not a theme", () => {
    window.localStorage.setItem(themeStorageKey, "catppuccin-mocha");
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(root.dataset.theme).toBe("burn-dark");
  });

  it("follows a choice made in another window", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: themeStorageKey, newValue: "rugburn-dark" }),
      );
    });
    expect(root.dataset.theme).toBe("rugburn-dark");
  });

  it("refuses an unknown theme", () => {
    render(
      <ThemeProvider>
        <Grab />
      </ThemeProvider>,
    );
    expect(() => switchTo("nope")).toThrow("Unknown theme: nope");
  });

  it("needs a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow("useTheme needs a ThemeProvider above it.");
  });
});
