import { describe, expect, it } from "vitest";
import { compareAll } from "./goldenCompare";

describe("golden runs (plan ch. 16.1)", () => {
  for (const r of compareAll("sjezd")) {
    it(r.name, () => {
      expect(r.errors, r.summary).toEqual([]);
    });
  }
});
