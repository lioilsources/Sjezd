// Reference riders (plan ch. 16.2). Port of refsim ski_bot 1:1.
import type { SkiParams } from "../data/disciplines";
import { D2R, G } from "./const";
import { clamp, lerp, sign } from "./math";
import { skiHold } from "./ski";
import type { TrackFrame } from "./track/frame";
import type { InputFrame } from "./types";

export interface SkiBotView {
  s: number;
  u: number;
  v: number;
  psi: number;
}

export interface SkiBotOut {
  cx: number;
  cy: number;
  prejump: boolean;
}

export type SkiBot = (st: SkiBotView) => SkiBotOut;

export function skiBot(frame: TrackFrame, p: SkiParams, line: (s: number) => number): SkiBot {
  const lips = frame.segs.filter((seg) => seg.lip).map((seg) => seg.s0);
  const fired = new Set<number>();
  return (st) => {
    const { s, u, v, psi } = st;
    const La = clamp(v * 0.8, 12.0, 35.0);
    const ut = line(s + La);
    const psiDes = Math.atan2(ut - u, La);
    const kap = frame.kappa(Math.min(s + La * 0.3, frame.length - 1));
    const sDot = (v * Math.cos(psi)) / (1.0 + kap * u);
    const omega = (psiDes - psi) / 0.45 - kap * sDot;
    const th = frame.theta(s);
    const cf = frame.prop("cf", s) * D2R;
    let aDes = omega * v - G * Math.cos(th) * Math.sin(cf);
    const grip = frame.prop("grip", s);
    const aN = Math.max(0.0, G * Math.cos(th) * Math.cos(cf) - (v * Math.cos(psi)) ** 2 * frame.dtheta(s));
    // tuck when its limit is enough
    const limT = 0.85 * Math.min(skiHold(p, 1.0, aN, grip), (v * v) / (p.R_sc * Math.cos(p.phi_tuck * D2R)));
    const tuck = Math.abs(aDes) < limT;
    const post = tuck ? 1.0 : 0.0;
    const lim = 0.92 * Math.min(skiHold(p, post, aN, grip), (v * v) / (p.R_sc * Math.cos(lerp(p.phi_up, p.phi_tuck, post) * D2R)));
    aDes = clamp(aDes, -lim, lim);
    const A = lerp(p.A_up, p.A_tuck, post);
    const cx = sign(aDes) * Math.pow(Math.abs(aDes) / A, 1.0 / 1.3);
    // prejump: once, 0.30 s before each edge
    let pre = false;
    for (const ls of lips) {
      if (!fired.has(ls) && 0.0 < (ls - s) / Math.max(v, 1.0) && (ls - s) / Math.max(v, 1.0) <= 0.3) {
        fired.add(ls);
        pre = true;
      }
    }
    return { cx: clamp(cx, -1, 1), cy: tuck ? 1.0 : 0.0, prejump: pre };
  };
}

export function botInput(o: SkiBotOut): InputFrame {
  return { cx: o.cx, cy: o.cy, buttons: { action: o.prejump, tapL: false, tapR: false } };
}
