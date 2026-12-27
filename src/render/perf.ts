// Dynamic resolution (plan ch. 13.4): when 30 frames average over 18 ms, render 0.1 coarser (up to 2.0);
// under 14 ms, go back towards the native limit.
import type { Engine } from "@babylonjs/core/Engines/engine";
import { PERF } from "../data/look";

export class DynamicResolution {
  private sum = 0;
  private n = 0;
  readonly base: number;

  constructor(private engine: Engine) {
    this.base = engine.getHardwareScalingLevel();
  }

  /** Feed one frame time [s]; frames while paused or hidden should not be fed. */
  frame(dt: number): void {
    if (dt <= 0 || dt > 0.25) return;
    this.sum += dt * 1000;
    if (++this.n < PERF.window) return;
    const avg = this.sum / this.n;
    this.sum = 0;
    this.n = 0;
    const cur = this.engine.getHardwareScalingLevel();
    let next = cur;
    if (avg > PERF.slowMs) next = Math.min(PERF.maxScaling, cur + PERF.step);
    else if (avg < PERF.fastMs) next = Math.max(this.base, cur - PERF.step);
    if (Math.abs(next - cur) > 1e-3) this.engine.setHardwareScalingLevel(next);
  }
}
