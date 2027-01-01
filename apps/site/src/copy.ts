/** Puts a block of code on the clipboard, and says so. */
export function copying(page: Document) {
  for (const button of page.querySelectorAll<HTMLButtonElement>("[data-copy]"))
    button.addEventListener("click", async () => {
      const text = button.closest(".code")?.querySelector("code")?.textContent ?? "";
      let said = "Copied";
      try {
        await navigator.clipboard.writeText(text.trimEnd());
        button.dataset.copied = "";
      } catch {
        said = "Select the text to copy it";
      }
      button.setAttribute("aria-label", said);
      setTimeout(() => {
        delete button.dataset.copied;
        button.setAttribute("aria-label", "Copy");
      }, 1600);
    });
}
