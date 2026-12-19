import { describe, expect, it } from "vitest";
import { KOTLINA } from "../src/data/tracks/kotlina";
import { SLEDS } from "../src/data/disciplines";
import { sledBot } from "../src/sim/bot";
import { createSledSim, stepSled } from "../src/sim/sled";
import { input } from "../src/sim/types";
import { TrackFrame } from "../src/sim/track/frame";
import { troughSurface } from "../src/sim/track/trough";
import { sectionAt, sliceStations } from "../src/render/troughShape";

// Plan ch. 7 table: [segment, s0, L]
const TABLE: [string, number, number][] = [
  ["Start", 0, 50], ["R1", 50, 30], ["K1", 80, 30.8], ["R2", 110.8, 20], ["K2", 130.8, 65.8], ["R3", 196.6, 30],
  ["K3 Kruh", 226.6, 131.1], ["R4", 357.7, 35], ["K4", 392.7, 56.7], ["K5", 449.4, 56.7], ["K6", 506.0, 51.4],
  ["R5", 557.4, 60], ["K7 Omega", 617.4, 113.0], ["R6", 730.4, 30], ["K8", 760.4, 106.3], ["R7", 866.7, 50],
  ["K9 Cilova", 916.7, 86.6], ["Cilova rovina", 1003.4, 40], ["Dojezd", 1043.4, 130],
];
const f = new TrackFrame(KOTLINA);

/** Distance from a point to a polyline in the cross-section plane. */
function distance(x: number, y: number, pts: { lat: number; h: number }[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.lat - a.lat, dy = b.h - a.h;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.lat) * dx + (y - a.h) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - a.lat - t * dx, y - a.h - t * dy));
  }
  return best;
}

describe("trough Kotlina", () => {
  it("segments match the plan table", () => {
    for (const [name, s0, L] of TABLE) {
      expect(Math.abs(f.seg(name).s0 - s0), name).toBeLessThanOrEqual(0.1);
      expect(Math.abs(f.seg(name).L - L), name).toBeLessThanOrEqual(0.1);
    }
  });

  it("the Kruh crosses over R3 with 11.9 m of clearance", () => {
    const a = f.sample(210);
    let best = Infinity, dy = 0;
    for (let s = 360; s < 390; s += 0.5) {
      const b = f.sample(s);
      const d = Math.hypot(a.x - b.x, a.zLeft - b.zLeft);
      if (d < best) [best, dy] = [d, a.y - b.y];
    }
    expect(best).toBeLessThan(2);
    expect(Math.abs(dy)).toBeCloseTo(11.9, 0);
  });

  it("riders sit on the mesh: no floating, no sinking", () => {
    const stations = sliceStations(f);
    for (const id of ["bob", "skeleton", "sane"] as const) {
      const sim = createSledSim(f, SLEDS[id]);
      const bot = sledBot(f, SLEDS[id]);
      let worst = 0, at = 0, i = 0;
      while (!sim.st.done) {
        const o = bot(sim.st);
        stepSled(sim, input(o.cx, o.cy));
        if (sim.st.steps % 4) continue;
        const { s, u } = sim.st;
        while (stations[i + 1] < s) i++;
        const a = sectionAt(f, stations[i]), b = sectionAt(f, stations[i + 1]);
        const k = (s - a.s) / (b.s - a.s);
        const mid = a.pts.map((p, j) => ({ lat: p.lat + (b.pts[j].lat - p.lat) * k, h: p.h + (b.pts[j].h - p.h) * k }));
        const g = troughSurface(f, s, u);
        const d = distance(g.lat, g.h, mid);
        if (d > worst) [worst, at] = [d, s];
      }
      expect(worst, `${id} at s=${at.toFixed(1)}`).toBeLessThan(0.03);
    }
  });
});

describe("sled input", () => {
  const ride = (id: "bob" | "skeleton" | "sane", cy: number, action: boolean, steps = 2400) => {
    const sim = createSledSim(f, SLEDS[id], { damping: true });
    for (let i = 0; i < steps; i++) stepSled(sim, input(0, cy, action));
    return sim.st;
  };
  it("luge goes aero by leaning back, bob by leaning forward", () => {
    expect(ride("sane", -1, false).posture).toBe(1);
    expect(ride("sane", 1, false).posture).toBe(0);
    expect(ride("bob", 1, false).posture).toBe(1);
  });
  it("stabilisation brakes skeleton and luge, the bob ignores it", () => {
    expect(ride("skeleton", 0, true).s).toBeLessThan(ride("skeleton", 0, false).s);
    expect(ride("sane", 0, true).s).toBeLessThan(ride("sane", 0, false).s);
    expect(ride("bob", 0, true).s).toBe(ride("bob", 0, false).s);
  });
  it("positive cx steers right on the flat", () => {
    const sim = createSledSim(f, SLEDS.sane);
    for (let i = 0; i < 60; i++) stepSled(sim, input(0.3, 0));
    expect(sim.st.u).toBeGreaterThan(0);
  });
});
