/**
 * Display helpers. They only change how a number LOOKS, never its value:
 * if showing a number with the requested decimals would round it, they throw,
 * so a meaning-changing rounding can never reach the page silently.
 */
function fixed(value: number, digits: number): string {
  const s = value.toFixed(digits);
  if (Math.abs(Number(s) - value) > 1e-9 * Math.max(1, Math.abs(value))) {
    throw new Error(`Showing ${value} with ${digits} decimals would change it`);
  }
  return s;
}

/** 0.607 -> "0.607" ; 95 -> "95.0" (digits = 1) */
export const num = (x: number, digits: number) => fixed(x, digits);

/** 0.869 -> "86.9%" ; 0.00177 -> "0.177%" (digits = 3) */
export const pct = (x: number, digits = 1) => `${fixed(x * 100, digits)}%`;

/** 1015882 -> "1,015,882" */
export const int = (x: number) => {
  if (!Number.isInteger(x)) throw new Error(`${x} is not a whole number`);
  return x.toLocaleString("en-US");
};
