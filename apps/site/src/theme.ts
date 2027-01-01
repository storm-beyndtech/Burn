const KEY = "burn.site.theme";

/** The button that swaps dark for light, and remembers it. */
export function theming(page: Document) {
  const root = page.documentElement;
  const button = page.querySelector<HTMLButtonElement>("[data-theme-toggle]");
  if (!button) return;
  const tell = () => button.setAttribute("aria-pressed", String(root.dataset.theme === "light"));
  button.addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    tell();
    try {
      localStorage.setItem(KEY, root.dataset.theme);
    } catch {
      // A browser that keeps nothing still changes the theme for now.
    }
  });
  tell();
}
