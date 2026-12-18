// Track coordinates -> Babylon world (plan ch. 4.3): B = (−zLeft, y, x).
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TrackFrame } from "../sim/track/frame";

export interface Basis {
  c: Vector3;
  f: Vector3;
  r: Vector3;
  n: Vector3;
}

/** Axis point and unit vectors (forward, right, up in the cross-section) at s. */
export function basisAt(frame: TrackFrame, s: number): Basis {
  const a = frame.sample(s);
  const th = frame.theta(s);
  const c = new Vector3(-a.zLeft, a.y, a.x);
  const f = new Vector3(-Math.sin(a.psi) * Math.cos(th), -Math.sin(th), Math.cos(a.psi) * Math.cos(th));
  const r = new Vector3(Math.cos(a.psi), 0, Math.sin(a.psi));
  const n = Vector3.Cross(f, r).normalize();
  return { c, f, r, n };
}

/** World point at (s, u) with absolute height y. */
export function worldAt(frame: TrackFrame, s: number, u: number, y: number): Vector3 {
  const a = frame.sample(s);
  return new Vector3(-a.zLeft + u * Math.cos(a.psi), y, a.x + u * Math.sin(a.psi));
}
