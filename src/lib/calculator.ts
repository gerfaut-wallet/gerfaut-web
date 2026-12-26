/** A pocket calculator, one key at a time, from left to right. `typed` is
    what the last "=" was pressed on when nothing but digits had been
    entered: the app reads its PIN there. */
export interface Calculator {
  value: string;
  history: string;
  typed?: string;
}

const operations: Record<string, (a: number, b: number) => number> = {
  "+": (a, b) => a + b,
  "−": (a, b) => a - b,
  "×": (a, b) => a * b,
  "÷": (a, b) => a / b,
};

const format = (n: number) =>
  Number.isFinite(n) ? String(Number(n.toPrecision(12))).replace("-", "−") : "Error";
const parse = (text: string) => Number(text.replace("−", "-"));

export function createCalculator(): (key: string) => Calculator {
  let value = "0";
  let history = "";
  let left: number | undefined;
  let operator = "";
  // The next digit starts a new number.
  let fresh = true;

  const clear = () => {
    value = "0";
    history = "";
    left = undefined;
    operator = "";
    fresh = true;
  };
  const settle = () => {
    if (left !== undefined && operator && !fresh) value = format(operations[operator](left, parse(value)));
  };

  return (key) => {
    if (value === "Error") clear();
    if (/^\d$/.test(key)) {
      if (fresh && !operator) history = "";
      if (fresh || value === "0") value = key;
      else if (value.length < 12) value += key;
      fresh = false;
    } else if (key === ".") {
      if (fresh) value = "0";
      if (!value.includes(".")) value += ".";
      fresh = false;
    } else if (key === "C") {
      clear();
    } else if (key === "back") {
      value = fresh || value.length < 2 ? "0" : value.slice(0, -1);
      if (value === "−") value = "0";
    } else if (key === "±") {
      if (parse(value)) value = value.startsWith("−") ? value.slice(1) : `−${value}`;
    } else if (key === "%") {
      value = format(parse(value) / 100);
    } else if (key in operations) {
      settle();
      left = parse(value);
      operator = key;
      history = `${value} ${key}`;
      fresh = true;
    } else if (key === "=") {
      const typed = !operator && !fresh && /^\d+$/.test(value) ? value : undefined;
      if (operator && left !== undefined) {
        history = `${history} ${value} =`;
        fresh = false;
        settle();
      }
      left = undefined;
      operator = "";
      fresh = true;
      return { value, history, typed };
    }
    return { value, history };
  };
}
