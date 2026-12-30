// The engines may differ in the last bits of these functions (V8 and JavaScriptCore
// use different libraries), so the results are rounded far above that difference.
// Math.sqrt and the arithmetic operators are exact everywhere and need no wrapper.
const PRECISION = 1e9;

const settle = (value: number): number =>
  Math.round(value * PRECISION) / PRECISION;

export const stableExp = (value: number): number => settle(Math.exp(value));

export const stableSin = (value: number): number => settle(Math.sin(value));

const stablePow = (base: number, exponent: number): number =>
  settle(base ** exponent);

/** A delay that is mostly short and now and then long: what makes an edge ragged. */
export const randomDelay = (uniform: number, sharpness: number): number =>
  stablePow(settle(-Math.log(1 - uniform * 0.98)), sharpness);
