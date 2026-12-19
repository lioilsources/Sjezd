// Trough cross-sections for the mesh, from the same profile function as the physics
// (plan ch. 7.2, 13.2). No Babylon here, so tests can compare the mesh with the simulation.
import { TROUGH } from "../data/disciplines";
import { sign } from "../sim/math";
import type { TrackFrame } from "../sim/track/frame";
import { troughProfile } from "../sim/track/trough";

export const POINTS = 28;
export const SLICE = 1.0;
export const WALL_H = 0.55;
const LIP_EXTRA = 0.15;

/** Point in track axes: lat to the right of the axis, h above the floor; beta = unsigned surface angle. */
export interface ShapePoint {
  lat: number;
  h: number;
  beta: number;
}

export interface Section {
  s: number;
  out: number;
  /** Wall fullness 0..1. */
  q: number;
  /** Left wall top, ice points left to right, right wall top. */
  pts: ShapePoint[];
  lip: ShapePoint;
}

/** Slices every metre plus the exact segment boundaries, where the outer side may flip. */
export function sliceStations(frame: TrackFrame): number[] {
  const end = frame.length - 0.01;
  const raw = [end, ...frame.segs.map((g) => g.s0)];
  for (let s = 0; s < end; s += SLICE) raw.push(s);
  raw.sort((a, b) => a - b);
  return raw.filter((s, i) => i === 0 || s - raw[i - 1] > 1e-6);
}

export function sectionAt(frame: TrackFrame, s: number): Section {
  const out = sign(frame.kappa(s));
  const b = frame.bank(s);
  const rho = frame.prop("rho", s, 0.0);
  const uW = TROUGH.W / 2;
  const q = Math.min(1, 2 * b);
  const at = (w: number): ShapePoint => {
    const t = troughProfile(w, b, rho, uW);
    return { lat: out * t.d, h: t.h, beta: t.beta };
  };
  const wEnd = troughProfile(0, b, rho, uW).wLip + LIP_EXTRA * q;
  const ice: ShapePoint[] = [];
  for (let i = 0; i < POINTS; i++) ice.push(at(-uW + ((wEnd + uW) * i) / (POINTS - 1)));
  const lip = ice[POINTS - 1];
  const inner: ShapePoint = { lat: -out * uW, h: WALL_H, beta: 0 };
  // the vertical outer wall of straights shrinks to nothing as the banked wall grows
  const up = WALL_H * (1 - q);
  const outer: ShapePoint = { lat: lip.lat - out * Math.sin(lip.beta) * up, h: lip.h + Math.cos(lip.beta) * up, beta: lip.beta };
  const pts = [inner, ...ice, outer];
  if (out < 0) pts.reverse();
  return { s, out, q, pts, lip };
}
