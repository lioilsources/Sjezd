// Ice trough cross-profile (plan ch. 7.2). Port of refsim trough_profile.
import { TROUGH } from "../../data/disciplines";
import { sign } from "../math";
import type { TrackFrame } from "./frame";

export interface TroughPoint {
  /** Surface angle [rad]. */
  beta: number;
  /** Horizontal offset from the axis towards the outer wall [m]. */
  d: number;
  /** Height above the floor [m]. */
  h: number;
  onArc: boolean;
  wLip: number;
}

/** w = lateral coordinate towards the outer wall (w < 0 = inner side, flat floor). */
export function troughProfile(w: number, b: number, rho: number, uW: number): TroughPoint {
  const uF = TROUGH.u_f;
  const q = Math.min(1.0, 2.0 * b); // the wall is full height half way through the transition
  const betaM = q * TROUGH.beta_top;
  const wLip = uF + (uW - uF) * (1.0 - q) + rho * TROUGH.beta_top * q;
  if (w <= uF || betaM <= 0.0) return { beta: 0.0, d: w, h: 0.0, onArc: false, wLip };
  const a = (w - uF) / rho;
  if (a <= betaM) return { beta: a, d: uF + rho * Math.sin(a), h: rho * (1.0 - Math.cos(a)), onArc: true, wLip };
  const e = w - uF - rho * betaM;
  return {
    beta: betaM,
    d: uF + rho * Math.sin(betaM) + e * Math.cos(betaM),
    h: rho * (1.0 - Math.cos(betaM)) + e * Math.sin(betaM),
    onArc: false,
    wLip,
  };
}

/** Surface under lateral position u in track axes: lateral offset and angle are signed (+ right). */
export function troughSurface(frame: TrackFrame, s: number, u: number): { lat: number; h: number; beta: number } {
  const out = sign(frame.kappa(s));
  const t = troughProfile(u * out, frame.bank(s), frame.prop("rho", s, 0.0), TROUGH.W / 2.0);
  return { lat: out * t.d, h: t.h, beta: out * t.beta };
}
