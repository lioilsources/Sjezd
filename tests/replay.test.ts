// M6 (plan ch. 15.1-15.2): the record round-trips, and a replayed record gives the same official time
// to the step in every discipline x mode; a changed frame or header is rejected.
import { describe, expect, it } from "vitest";
import { DISCIPLINES } from "../src/data/disciplines";
import { decodeReplay, quantize, Recorder } from "../src/game/replay";
import { Session } from "../src/game/session";
import { frame, scriptedStart } from "./drive";

function ride(d: (typeof DISCIPLINES)[number], mode: "manual" | "assisted"): Session {
  const ses = new Session(d);
  ses.mode = mode;
  ses.reset("READY");
  ses.go();
  while (ses.phase === "COUNTDOWN") ses.step(frame());
  scriptedStart(ses);
  // the reference rider with a wobble, so the record is not one long run of equal frames
  let k = 0;
  while (ses.phase === "RUN" && k < 240 * 120) {
    const b = ses.run.bot();
    ses.step({ ...b, cx: b.cx + 0.05 * Math.sin(k / 37), cy: b.cy });
    k++;
  }
  return ses;
}

describe("replay record", () => {
  it("round-trips frames, long equal runs and negative values", () => {
    const r = new Recorder();
    const frames = [
      ...Array.from({ length: 600 }, () => frame({ action: true }, { cx: -1, cy: 0.5, buttons: frame().buttons })),
      ...Array.from({ length: 50 }, (_, i) => frame(i % 2 ? { tapL: true } : { tapR: true }, { cx: i / 50 - 0.5, cy: -0.3, buttons: frame().buttons })),
    ].map(quantize);
    frames.forEach((f) => r.push(f));
    const rep = decodeReplay(r.encode({ discipline: "bob", mode: "manual", trackId: "kotlina", timeMs: 1234 }))!;
    expect(rep.header).toMatchObject({ ver: 1, discipline: "bob", mode: "manual", trackId: "kotlina", timeMs: 1234, steps: 650 });
    expect(rep.frames).toEqual(frames);
  });

  it("rejects garbage", () => {
    expect(decodeReplay("")).toBeNull();
    expect(decodeReplay("abc.def")).toBeNull();
  });

  for (const d of DISCIPLINES) {
    for (const mode of ["assisted", "manual"] as const) {
      it(`${d} ${mode}: replay gives the same time to the step and rides as the ghost`, () => {
        const ses = ride(d, mode);
        expect(ses.result?.status).toBe("finish");
        const raw = ses.replay()!;
        expect(raw.length).toBeLessThan(120_000);
        const rep = decodeReplay(raw)!;
        expect(rep.header.timeMs).toBe(ses.result!.timeMs);
        expect(rep.header.steps).toBe(ses.recorder.steps);
        const check = new Session(d);
        check.mode = mode;
        expect(check.checkReplay(rep)).toBe(true);

        // changed frames (one second of hard steering mid-run) change the run
        const mid = Math.floor(rep.frames.length / 2);
        const bad = { ...rep, frames: rep.frames.map((f, i) => (i >= mid && i < mid + 240 ? { ...f, cx: 1 } : f)) };
        expect(check.checkReplay(bad)).toBe(false);
        // another mode or discipline is not replayed
        check.mode = mode === "manual" ? "assisted" : "manual";
        expect(check.checkReplay(rep)).toBe(false);

        // as the ghost: replays from the first start step and finishes with the recorded time
        const g = new Session(d);
        g.mode = mode;
        g.ghostReplay = rep;
        g.reset("READY");
        expect(g.ghostKind).toBe("pb");
        g.go();
        while (g.phase === "COUNTDOWN") g.step(frame());
        for (let i = 0; i < rep.frames.length + 10 && !g.ghost.done(); i++) g.step(frame());
        expect(g.ghost.official().status).toBe("finish");
        expect(g.ghost.official().timeMs).toBe(rep.header.timeMs);
      });
    }
  }
});
