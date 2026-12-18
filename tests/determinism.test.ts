import { describe, expect, it } from "vitest";
import { fingerprint, runSkiScenario, SKI_SCENARIOS } from "../src/sim/scenarios";

describe("determinism", () => {
  it("three runs give the same state fingerprint", () => {
    const sc = SKI_SCENARIOS[0];
    const prints = [0, 1, 2].map(() => fingerprint(runSkiScenario(sc).sim));
    expect(new Set(prints).size).toBe(1);
  });
});
