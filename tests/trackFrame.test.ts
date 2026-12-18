import { describe, expect, it } from "vitest";
import { CERNA_STENA, SKI_GATES } from "../src/data/tracks/cernaStena";
import { TrackFrame } from "../src/sim/track/frame";
import { buildGates } from "../src/sim/track/piste";

// Plan ch. 5 table: [segment, s0, L]
const SKI_TABLE: [string, number, number][] = [
  ["Start", 0.0, 15], ["Startovni hang", 15.0, 110], ["Plosina", 125.0, 45], ["Hrana", 170.0, 12],
  ["Dopad", 182.0, 80], ["Kotel", 262.0, 96.3], ["Karusel", 358.3, 160.5], ["Traverz", 518.8, 150],
  ["Esicko L", 668.8, 108.5], ["Esicko P", 777.3, 108.5], ["Lesni roura", 885.9, 190],
  ["Cilova hrana", 1075.9, 14], ["Cilovy dopad", 1089.9, 60], ["Cilovy hang", 1149.9, 82.4],
  ["Cilova rovina", 1232.2, 60], ["Dojezd", 1292.2, 140],
];
const GATE_S = [75.5, 152.0, 242.0, 310.2, 406.5, 473.9, 563.8, 638.8, 723.1, 831.6, 933.4, 1037.9, 1191.0, 1268.2];

describe("TrackFrame Černá stěna", () => {
  const f = new TrackFrame(CERNA_STENA);
  it("segment starts and lengths match the plan table", () => {
    for (const [name, s0, L] of SKI_TABLE) {
      const seg = f.seg(name);
      expect(Math.abs(seg.s0 - s0), name).toBeLessThanOrEqual(0.1);
      expect(Math.abs(seg.L - L), name).toBeLessThanOrEqual(0.1);
    }
  });
  it("finish at 1292.2 m, drop to finish 359 m", () => {
    const sFin = f.sOf("Dojezd");
    expect(sFin).toBeCloseTo(1292.2, 1);
    expect(Math.abs(-f.yc(sFin) - 359)).toBeLessThanOrEqual(0.5);
  });
  it("gate positions match the plan table", () => {
    buildGates(f, SKI_GATES).forEach((g, i) => expect(Math.abs(g.s - GATE_S[i])).toBeLessThanOrEqual(0.1));
  });
  it("curvature sign: Karusel turns left", () => {
    const k = f.seg("Karusel");
    expect(f.kappa((k.s0 + k.s1) / 2)).toBeGreaterThan(0);
  });
});
