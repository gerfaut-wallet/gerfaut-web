/** The copy buttons of a page (`CodeBlock`): the clipboard when the page
    is allowed to write it, a short check on the button, and the same news
    in `said`, a live region. Without clipboard access the text is selected
    instead, so that a manual copy is one keystroke. */
export function startCopy(said: HTMLElement | null) {
  const say = (text: string) => {
    if (!said) return;
    // Emptied first, so that a second copy of the same block is read out.
    said.textContent = "";
    setTimeout(() => (said.textContent = text), 50);
  };
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
    button.addEventListener("click", async () => {
      const what = button.getAttribute("aria-label")?.replace(/^Copy: /, "") ?? "";
      try {
        await navigator.clipboard.writeText(button.dataset.copy ?? "");
      } catch {
        const code = button.parentElement?.querySelector("code");
        if (code) {
          const range = document.createRange();
          range.selectNodeContents(code);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        }
        say(`No clipboard access: ${what} is selected instead, ready to copy.`);
        return;
      }
      button.setAttribute("data-done", "");
      say(`Copied: ${what}.`);
      setTimeout(() => button.removeAttribute("data-done"), 1500);
    });
  }
}
