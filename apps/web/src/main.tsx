import "@burn/tokens/fonts.css";
import "@burn/tokens/tokens.css";
import "@burn/themes/skins/dockview.css";
import { ThemeProvider } from "@burn/themes";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, type AppProps } from "./App";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Application root is missing.");
}

/** In development the address can ask for a case on this machine: `/?case=NAME` (ADR-046). */
async function asked(): Promise<AppProps["load"]> {
  if (!import.meta.env.DEV) return undefined;
  const { askedCase, loadLocalCase } = await import("./local-case");
  const name = askedCase(window.location.search);
  return name === null ? undefined : () => loadLocalCase(name);
}

const app = createRoot(root);
void asked().then((load) =>
  app.render(
    <StrictMode>
      <ThemeProvider>
        <App {...(load && { load })} />
      </ThemeProvider>
    </StrictMode>,
  ),
);
