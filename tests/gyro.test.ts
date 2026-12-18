import { describe, expect, it } from "vitest";
import { curve, rollPitch } from "../src/input/gyro";
import { q8 } from "../src/input/com";

const deg = (r: number) => (r * 180) / Math.PI;

describe("tilt math (plan ch. 10.1)", () => {
  it("portrait upright is neutral, top edge away gives positive pitch", () => {
    const n = rollPitch(90, 0, 0);
    expect(deg(n.roll)).toBeCloseTo(0, 6);
    expect(deg(n.pitch)).toBeCloseTo(0, 6);
    expect(deg(rollPitch(80, 0, 0).pitch)).toBeCloseTo(10, 6);
  });
  it("landscape 90: upright is neutral, right screen edge down gives positive roll", () => {
    const n = rollPitch(0, -90, 90);
    expect(deg(n.roll)).toBeCloseTo(0, 6);
    expect(deg(n.pitch)).toBeCloseTo(0, 6);
    expect(deg(rollPitch(10, -90, 90).roll)).toBeCloseTo(10, 6);
  });
  it("landscape 270 mirrors landscape 90", () => {
    const n = rollPitch(0, 90, 270);
    expect(deg(n.roll)).toBeCloseTo(0, 6);
    expect(deg(n.pitch)).toBeCloseTo(0, 6);
    expect(deg(rollPitch(-10, 90, 270).roll)).toBeCloseTo(10, 6);
  });
  it("landscape: top edge away gives positive pitch in both orientations", () => {
    expect(deg(rollPitch(0, -80, 90).pitch)).toBeCloseTo(10, 6);
    expect(deg(rollPitch(0, 80, 270).pitch)).toBeCloseTo(10, 6);
  });
  it("curve: dead zone, linear, clipped", () => {
    expect(curve(1, 1.5, 22)).toBe(0);
    expect(curve(-11.75, 1.5, 22)).toBeCloseTo(-0.5, 9);
    expect(curve(40, 1.5, 22)).toBe(1);
  });
  it("int8 quantisation", () => {
    expect(q8(1)).toBe(1);
    expect(q8(0.5)).toBeCloseTo(64 / 127, 12);
    expect(q8(-2)).toBe(-1);
  });
});
