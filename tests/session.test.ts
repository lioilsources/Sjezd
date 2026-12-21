// M3: the whole loop menu -> ready -> countdown -> start -> run -> result -> again, in all eight
// discipline x mode combinations, with scripted start taps and the reference rider steering.
import { describe, expect, it } from "vitest";
import { DISCIPLINES, SLEDS, type DisciplineId } from "../src/data/disciplines";
import { Session, type Mode } from "../src/game/session";
import { DT } from "../src/sim/const";
import { poleScore, pullTension, pushIdeal } from "../src/sim/start";
import { NO_BUTTONS, type Buttons, type InputFrame } from "../src/sim/types";

const frame = (b: Partial<Buttons> = {}, base?: InputFrame): InputFrame => ({
  cx: base?.cx ?? 0, cy: base?.cy ?? 0, buttons: { ...NO_BUTTONS, ...b },
});

/** Drives the start sequence like a good player: taps at the right spacing, action at the right time. */
function scriptedStart(ses: Session): number {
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

function fullLoop(d: DisciplineId, mode: Mode): Session {
  const ses = new Session(d);
  expect(ses.phase).toBe("MENU");
  ses.mode = mode;
  ses.reset("READY");
  ses.go();
  expect(ses.phase).toBe("COUNTDOWN");
  let n = 0;
  while (ses.phase === "COUNTDOWN") { ses.step(frame()); n++; }
  expect(n * DT).toBeCloseTo(1.8, 1);
  expect(ses.events.filter((e) => e === "beep")).toHaveLength(3);
  expect(ses.events).toContain("go");
  expect(ses.phase).toBe("START");
  scriptedStart(ses);
  expect(ses.phase).toBe("RUN");
  const st = ses.run.start!;
  expect(st.q).toBeGreaterThan(0.6);
  let k = 0;
  while (ses.phase === "RUN" && k++ < 240 * 120) ses.step(ses.run.bot());
  return ses;
}

describe("run loop (M3)", () => {
  for (const d of DISCIPLINES) {
    for (const mode of ["assisted", "manual"] as const) {
      it(`${d} ${mode}: start, finish, outrun, restart`, () => {
        const ses = fullLoop(d, mode);
        expect(ses.phase).toBe("OUTRUN");
        expect(ses.result?.status).toBe("finish");
        const ms = ses.result!.timeMs;
        expect(ms).toBeGreaterThan(35000);
        expect(ms).toBeLessThan(60000);
        // outrun: automatic braking brings the rider to a stop on the run-out
        const s0 = ses.cur.s;
        for (let i = 0; i < 240 * 25; i++) ses.step(frame());
        expect(ses.cur.v).toBeLessThan(0.01);
        expect(ses.cur.s).toBeGreaterThan(s0 + 20);
        expect(ses.cur.s).toBeLessThan(ses.frame.length);
        const t0 = performance.now();
        ses.reset("READY");
        expect(performance.now() - t0).toBeLessThan(500);
        expect(ses.phase).toBe("READY");
        expect(ses.cur.s).toBe(0);
      });
    }
  }
});

describe("start scoring (plan ch. 9.2)", () => {
  it("pole pushes", () => {
    expect(poleScore(0.45, false)).toBe(1);
    expect(poleScore(0.25, false)).toBeCloseTo(0.5);
    expect(poleScore(0.8, false)).toBeCloseTo(0);
    expect(poleScore(0.05, true)).toBe(1);
  });
  it("push rhythm shortens from 0.40 to 0.24 s over 12 steps", () => {
    expect(pushIdeal(0)).toBeCloseTo(0.4);
    expect(pushIdeal(6)).toBeCloseTo(0.32);
    expect(pushIdeal(12)).toBeCloseTo(0.24);
    expect(pushIdeal(30)).toBeCloseTo(0.24);
  });
  it("luge gauge swings 0 -> 1 -> 0 every 0.9 s", () => {
    expect(pullTension(0)).toBe(0);
    expect(pullTension(0.45)).toBeCloseTo(1);
    expect(pullTension(0.9)).toBeCloseTo(0);
    expect(pullTension(0.675)).toBeCloseTo(0.5);
  });
  it("a bob that never loads loads itself past the zone and loses 8 %", () => {
    const ses = new Session("bob");
    ses.reset("READY");
    ses.go();
    while (ses.phase === "COUNTDOWN") ses.step(frame());
    let t = 0, side = -1;
    let vBefore = 0;
    while (ses.phase === "START") {
      const tap = Math.floor(t / 0.3) % 2 === 0 && t % 0.3 < 0.05;
      if (t % 0.3 < DT) side = -side;
      vBefore = ses.run.pose().v;
      ses.step(frame(tap ? (side < 0 ? { tapL: true } : { tapR: true }) : {}));
      t += DT;
    }
    const ss = ses.run.start!;
    expect(ss.autoLoad).toBe(true);
    expect(ses.cur.s).toBeGreaterThan(50);
    expect(ses.run.pose().v).toBeLessThan(vBefore * 0.95);
  });
  it("downhill waits in the gate until the action, the clock starts there", () => {
    const ses = new Session("sjezd");
    ses.reset("READY");
    ses.go();
    while (ses.phase === "COUNTDOWN") ses.step(frame());
    for (let i = 0; i < 480; i++) ses.step(frame());
    expect(ses.cur.s).toBe(0);
    expect(ses.run.live().time).toBe(0);
    expect(ses.ghost.moving()).toBe(false);
    ses.step(frame({ action: true }));
    ses.step(frame());
    expect(ses.cur.s).toBeGreaterThan(0);
    expect(ses.ghost.moving()).toBe(true);
  });
  it("a missed gate is a DNF in Manual and +1.5 s in Assisted", () => {
    for (const mode of ["manual", "assisted"] as const) {
      const ses = new Session("sjezd");
      ses.mode = mode;
      ses.botStart = true;
      ses.reset("READY");
      ses.startNow();
      // steer left past the first gate (the assisted guide pulls back, so steer harder there) (u = 0 +- 6 at s = 75.5), then follow the reference rider
      while (ses.running && ses.cur.s < 80) ses.step({ ...ses.run.bot(), cx: Math.max(-1, Math.min(1, (mode === "manual" ? (-8.5 - ses.cur.lat) * 0.25 : (-11 - ses.cur.lat) * 0.5))) });
      while (ses.running) ses.step(ses.run.bot());
      if (mode === "manual") {
        expect(ses.phase).toBe("DNF");
        expect(ses.result?.s).toBeCloseTo(75.5, 0);
      } else {
        expect(ses.result?.status).toBe("finish");
        expect(ses.result?.penalty).toBeGreaterThanOrEqual(1.5);
      }
    }
  });
});
