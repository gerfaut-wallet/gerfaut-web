import { createCalculator } from "./calculator";

/** The PIN the page gives beside the calculator. */
const pin = "2140";

// Enter and Space stay with the button they are on.
const keyboard: Record<string, string> = {
  "*": "×",
  "/": "÷",
  "-": "−",
  ",": ".",
  Backspace: "back",
  Escape: "C",
};

/** Makes the calculator of a page work, by touch and by keyboard, until the
    PIN and "=" open what it hides. */
export function startDisguise(root: HTMLElement): void {
  const find = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!;
  const calc = find("disguise-calc");
  const wallets = find("disguise-wallets");
  const again = find("disguise-again");
  const back = find("disguise-back");
  const status = find("disguise-status");
  const value = find("calc-value");
  const history = find("calc-history");
  const press = createCalculator();

  const show = (open: boolean) => {
    calc.hidden = open;
    wallets.hidden = !open;
    again.hidden = !open;
    status.textContent = open ? "The wallets are open." : "The calculator is back.";
  };
  const type = (key: string) => {
    const next = press(key);
    value.textContent = next.value;
    history.textContent = next.history;
    if (next.typed !== pin) return;
    value.textContent = press("C").value;
    show(true);
    back.focus({ preventScroll: true });
  };

  calc.addEventListener("click", (event) => {
    const key = (event.target as Element).closest<HTMLElement>("[data-calc-key]");
    if (key) type(key.dataset.calcKey!);
  });
  calc.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = keyboard[event.key] ?? event.key;
    if (!/^[\d.+=%×÷−C]$|^back$/.test(key)) return;
    event.preventDefault();
    type(key);
  });
  back.addEventListener("click", () => {
    show(false);
    calc.querySelector("button")!.focus({ preventScroll: true });
  });
}
