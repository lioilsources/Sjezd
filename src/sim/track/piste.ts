// Piste surface and gates (plan ch. 5).
import { D2R } from "../const";
import { lerp, smooth } from "../math";
import type { TrackFrame } from "./frame";

export interface Gate {
  s: number;
  u: number;
  half: number;
}

export function buildGates(frame: TrackFrame, spec: [string, number, number, number][]): Gate[] {
  return spec.map(([name, f, uc, hw]) => {
    const seg = frame.seg(name);
    return { s: seg.s0 + f * seg.L, u: uc, half: hw };
  });
}

/** Surface height y(s, u) = yc(s) − u·tan(cf). */
export function surfaceY(frame: TrackFrame, s: number, u: number): number {
  return frame.yc(s) - u * Math.tan(frame.prop("cf", s) * D2R);
}

/** Ideal line of the reference skier: gate centres joined by smooth(). */
export function skiLine(frame: TrackFrame, gates: Gate[]): (s: number) => number {
  const sFin = frame.sOf(frame.recipe.finish);
  const pts: [number, number][] = [[0.0, 0.0], ...gates.map((g): [number, number] => [g.s, g.u]), [sFin, 0.0], [frame.length, 0.0]];
  return (s: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      if (s <= pts[i + 1][0]) {
        const a = pts[i], b = pts[i + 1];
        return lerp(a[1], b[1], smooth((s - a[0]) / (b[0] - a[0])));
      }
    }
    return 0.0;
  };
}
