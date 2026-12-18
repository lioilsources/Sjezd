// Track recipe: list of straight (S) and turn (T) segments (plan ch. 4.2).

export interface SegProps {
  W?: number;
  cf?: number;
  grip?: number;
  lip?: boolean;
  rho?: number;
}

export type PropKey = "W" | "cf" | "grip" | "rho";

export interface StraightSeg extends SegProps {
  kind: "S";
  name: string;
  L: number;
  g: [number, number];
}

export interface TurnSeg extends SegProps {
  kind: "T";
  name: string;
  R: number;
  deg: number;
  g: [number, number];
  ramp: number;
}

export type RecipeSeg = StraightSeg | TurnSeg;

/** Straight segment: length L [m], slope g = (g0, g1) [deg]. */
export function S(name: string, L: number, g: [number, number], props: SegProps = {}): StraightSeg {
  return { kind: "S", name, L, g, ...props };
}

/** Turn: axis radius R [m], angle deg [deg] (+ left), transition ramp [m] at both ends. */
export function T(name: string, R: number, deg: number, g: [number, number], ramp: number, props: SegProps = {}): TurnSeg {
  return { kind: "T", name, R, deg, g, ramp, ...props };
}

/** Slope in percent to degrees (refsim pct). */
export function pct(p: number): number {
  return (Math.atan(p / 100.0) * 180.0) / Math.PI;
}

export function P(a: number, b: number): [number, number] {
  return [pct(a), pct(b)];
}

export interface TrackRecipe {
  id: string;
  segs: RecipeSeg[];
  defaults: Record<PropKey, number>;
  /** Finish line = start of this segment. */
  finish: string;
  /** Clock starts at this s [m]. */
  clock: number;
}
