// Merges keyboard, touch and tilt into one centre-of-mass input (plan ch. 10.2):
// the source that moved last is active. Output is quantised to int8 like the replay record.
import type { InputFrame } from "../sim/types";
import { Gyro } from "./gyro";
import type { Keyboard } from "./keyboard";
import type { Touch } from "./touch";

export type ControlMode = "tilt" | "touch";
type Source = "keyboard" | "touch" | "tilt";

export function q8(x: number): number {
  return Math.round(Math.max(-1, Math.min(1, x)) * 127) / 127;
}

export class Com {
  mode: ControlMode = "touch";
  active: Source = "keyboard";
  last: InputFrame = { cx: 0, cy: 0, buttons: { action: false, tapL: false, tapR: false } };

  constructor(readonly kb: Keyboard, readonly touch: Touch, readonly gyro: Gyro) {}

  /** Start sequence in progress: touches are taps and the start button (plan ch. 10.1). */
  private starting = false;

  setMode(m: ControlMode): void {
    this.mode = m;
    this.applyLayout();
    this.active = m === "tilt" ? "tilt" : "touch";
  }

  setStarting(on: boolean): void {
    if (on === this.starting) return;
    this.starting = on;
    // fingers that pressed during the start must not keep steering or holding the action
    if (!on) this.touch.release();
    this.applyLayout();
  }

  private applyLayout(): void {
    this.touch.layout = this.starting ? "start" : this.mode === "tilt" ? "tap" : "stick";
  }

  sample(dt: number): InputFrame {
    const k = this.kb.sample(dt);
    const kbBusy = k.cx !== 0 || k.cy !== 0 || k.buttons.action;
    if (kbBusy) this.active = "keyboard";
    else if (this.touch.stickActive && this.touch.lastMoved > this.kb.lastMoved) this.active = "touch";
    else if (this.active === "keyboard" && performance.now() - this.kb.lastMoved > 1500) {
      this.active = this.mode === "tilt" && this.gyro.live ? "tilt" : "touch";
    }
    let cx = 0, cy = 0;
    if (this.active === "keyboard") {
      cx = k.cx;
      cy = k.cy;
    } else if (this.active === "touch") {
      cx = this.touch.cx;
      cy = this.touch.cy;
    } else if (this.gyro.live) {
      cx = this.gyro.cx();
      cy = this.gyro.cy();
    }
    const action = k.buttons.action || this.touch.action;
    this.last = { cx: q8(cx), cy: q8(cy), buttons: { action, tapL: k.buttons.tapL || this.touch.tapL, tapR: k.buttons.tapR || this.touch.tapR } };
    this.touch.consume();
    return this.last;
  }
}
