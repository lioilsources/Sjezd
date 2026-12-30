// Shared drivers for session tests: input frames and a scripted human start.
import { SLEDS } from "../src/data/disciplines";
import type { Session } from "../src/game/session";
import { DT } from "../src/sim/const";
import { pushIdeal } from "../src/sim/start";
import { NO_BUTTONS, type Buttons, type InputFrame } from "../src/sim/types";

export const frame = (b: Partial<Buttons> = {}, base?: InputFrame): InputFrame => ({
  cx: base?.cx ?? 0, cy: base?.cy ?? 0, buttons: { ...NO_BUTTONS, ...b },
});

/** Drives the start sequence like a good player: taps at the right spacing, action at the right time. */
export function scriptedStart(ses: Session): number {
  const d = ses.discipline;
  let t = 0, side = -1, nextTap = 0.1, pressUntil = -1, taps = 0, steps = 0;
  while (ses.phase === "START" && steps < 240 * 20) {
    const ss = ses.run.start!;
    const b: Partial<Buttons> = {};
    if (d === "sjezd") {
      if (ss.stage === "gate") b.action = t > 0.05 && t < 0.1;
      else if (t >= nextTap) {
        b[side < 0 ? "tapL" : "tapR"] = true;
        if (t >= nextTap + 0.05) { side = -side; nextTap += 0.45; }
      }
    } else if (d === "sane") {
      // hold from 0.05 s, release at the top of the gauge (0.45 s of pull), then paddle every 0.38 s
      if (ss.stage === "pull") {
        b.action = t > 0.05 && t < 0.505;
        nextTap = t + 0.38;
      } else if (t >= nextTap) {
        b[side < 0 ? "tapL" : "tapR"] = true;
        if (t >= nextTap + 0.05) { side = -side; nextTap += 0.38; }
      }
    } else {
      const p = SLEDS[d as "bob"].start;
      if (p.kind === "push" && ses.cur.s >= p.load_s[0] + 1) pressUntil = pressUntil < 0 ? t + 0.1 : pressUntil;
      b.action = pressUntil > 0 && t < pressUntil;
      if (t >= nextTap) {
        b[side < 0 ? "tapL" : "tapR"] = true;
        if (t >= nextTap + 0.05) { side = -side; nextTap += pushIdeal(taps++); }
      }
    }
    ses.step(frame(b));
    t += DT;
    steps++;
  }
  return t;
}

