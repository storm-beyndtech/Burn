/** Puts a command on the clipboard, and says so. */
export function copying(page: Document) {
  for (const button of page.querySelectorAll<HTMLButtonElement>("[data-copy]"))
    button.addEventListener("click", async () => {
      const text = button.parentElement?.querySelector("code")?.textContent ?? "";
      try {
        await navigator.clipboard.writeText(text.trimEnd());
        button.textContent = "Copied";
      } catch {
        button.textContent = "Select it to copy";
      }
      setTimeout(() => {
        button.textContent = "Copy";
      }, 1600);
    });
}
