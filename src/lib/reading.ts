/** Follows the reading of a page: calls `turn` with the index of the last
    element whose top has passed a line of the window, given as a share of
    its height, and with 0 while none has. Before the end of the page, the line
    goes down to where the last element stops, so that each of those that can
    no longer rise to it has its turn. Called on every scroll, whether the index changed or not, so
    that a jump of any length lands on the right one. */
export function followReading(
  elements: readonly (HTMLElement | null)[],
  line: number,
  turn: (index: number) => void,
): void {
  let waiting = false;
  const read = () => {
    waiting = false;
    const height = window.innerHeight;
    const left = document.documentElement.scrollHeight - window.scrollY - height;
    const rest = (elements.at(-1)?.getBoundingClientRect().top ?? 0) - left + 1;
    const near = Math.max(0, 1 - left / (height * 0.75));
    const at = height * line + Math.max(0, rest - height * line) * near;
    let current = 0;
    for (const [index, element] of elements.entries()) {
      if (element && element.getBoundingClientRect().top <= at) current = index;
    }
    turn(current);
  };
  const ask = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(read);
  };
  window.addEventListener("scroll", ask, { passive: true });
  window.addEventListener("resize", ask);
  read();
}
