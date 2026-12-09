import "@burn/tokens/fonts.css";
import "@burn/tokens/tokens.css";
import "@burn/themes/skins/dockview.css";
import { ThemeProvider } from "@burn/themes";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Application root is missing.");
}

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
