// Small helpers, identical semantics to refsim.
export function clamp(x: number, a: number, b: number): number {
  return x < a ? a : x > b ? b : x;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smooth(t: number): number {
  t = clamp(t, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

/** sign(0) = +1, as in refsim. */
export function sign(x: number): number {
  return x >= 0 ? 1.0 : -1.0;
}
