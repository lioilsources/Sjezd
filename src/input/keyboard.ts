// Keyboard source (plan ch. 10.2): cx ramps 4/s, returns 6/s; ↑/W cy=+1, ↓/S cy=−1.
import type { InputFrame } from "../sim/types";

export class Keyboard {
  private down = new Set<string>();
  /** Keys pressed since the last sample: a press shorter than a frame still counts for one step. */
  private latched = new Set<string>();
  private cx = 0;
  private handlers = new Map<string, () => void>();
  lastMoved = 0;

  constructor(target: Window = window) {
    target.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      const k = e.code;
      this.down.add(k);
      this.latched.add(k);
      this.lastMoved = performance.now();
      const h = this.handlers.get(k);
      if (h) {
        h();
        e.preventDefault();
      }
      if (k === "Space" || k.startsWith("Arrow")) e.preventDefault();
    });
    target.addEventListener("keyup", (e) => this.down.delete(e.code));
    target.addEventListener("blur", () => this.down.clear());
  }

  on(code: string, fn: () => void): void {
    this.handlers.set(code, fn);
  }

  private held(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c) || this.latched.has(c));
  }

  /** Sample once per simulation step of length dt. */
  sample(dt: number): InputFrame {
    const l = this.held("ArrowLeft", "KeyA");
    const r = this.held("ArrowRight", "KeyD");
    const target = (r ? 1 : 0) - (l ? 1 : 0);
    if (target !== 0) {
      const rate = Math.sign(target) !== Math.sign(this.cx) && this.cx !== 0 ? 6 : 4;
      this.cx += Math.max(-rate * dt, Math.min(rate * dt, target - this.cx));
    } else {
      this.cx -= Math.max(-6 * dt, Math.min(6 * dt, this.cx));
    }
    const up = this.held("ArrowUp", "KeyW");
    const dn = this.held("ArrowDown", "KeyS");
    const cy = (up ? 1 : 0) - (dn ? 1 : 0);
    const out = { cx: this.cx, cy, buttons: { action: this.held("Space"), tapL: l, tapR: r } };
    this.latched.clear();
    return out;
  }

  reset(): void {
    this.cx = 0;
  }
}
