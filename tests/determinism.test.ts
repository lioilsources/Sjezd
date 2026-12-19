import { describe, expect, it } from "vitest";
import { ALL_SCENARIOS } from "../src/sim/scenarios";

describe("determinism", () => {
  for (const name of ["sjezd", "bob", "skeleton", "sane"]) {
    it(`${name}: three runs give the same state fingerprint`, () => {
      const sc = ALL_SCENARIOS.find((x) => x.name === name)!;
      const prints = [0, 1, 2].map(() => sc.run().print);
      expect(new Set(prints).size).toBe(1);
    });
  }
});
