// Touch source (plan ch. 10.2): left thumb floating stick (full deflection 70 px), right thumb action.
// In tilt mode any touch is the action. Two-finger double tap = restart.
// During the start sequence ("start" layout) the left and right halves are tap left / tap right and
// the action is the round button at the bottom centre (plan ch. 10.1); restart gestures are off there.
// Coordinates are stage coordinates (see stage.ts, forced landscape).

import { stageWidth, startButton, toStage } from "./stage";

const FULL = 70;

export class Touch {
  /** "stick": left stick + right action; "tap": every touch is the action (tilt mode); "start": halves + action button. */
  layout: "stick" | "tap" | "start" = "stick";
  private leftIds = new Set<number>();
  private rightIds = new Set<number>();
  /** Touches since the last sample: a tap shorter than a frame still counts for one step. */
  private latch = { action: false, tapL: false, tapR: false };
  cx = 0;
  cy = 0;
  lastMoved = 0;
  private stickId: number | null = null;
  private ox = 0;
  private oy = 0;
  private actionIds = new Set<number>();
  private down = new Map<number, number>();
  private lastTwo = 0;
  onTap: (x: number, y: number) => void = () => {};
  onRestart: () => void = () => {};
  /** Stick origin and knob for drawing, null when inactive. */
  stick: { ox: number; oy: number; x: number; y: number } | null = null;

  constructor(target: HTMLElement | Window = window) {
    const t = target as HTMLElement;
    t.addEventListener("pointerdown", (e) => this.down_(e as PointerEvent), { passive: false });
    t.addEventListener("pointermove", (e) => this.move(e as PointerEvent));
    t.addEventListener("pointerup", (e) => this.up(e as PointerEvent));
    t.addEventListener("pointercancel", (e) => this.up(e as PointerEvent));
  }

  private down_(e: PointerEvent): void {
    if (e.pointerType === "mouse") return;
    if ((e.target as HTMLElement).closest?.("button, .ui-panel")) return;
    this.down.set(e.pointerId, performance.now());
    const p = toStage(e.clientX, e.clientY);
    if (this.layout === "start") {
      const b = startButton();
      if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r) this.actionIds.add(e.pointerId);
      else if (p.x < stageWidth() / 2) this.leftIds.add(e.pointerId);
      else this.rightIds.add(e.pointerId);
      this.latchNow();
      this.onTap(p.x, p.y);
      return;
    }
    if (this.down.size === 2) {
      const now = performance.now();
      if (now - this.lastTwo < 450) {
        this.lastTwo = 0;
        this.onRestart();
        return;
      }
      this.lastTwo = now;
    }
    this.onTap(p.x, p.y);
    if (this.layout === "stick" && p.x < stageWidth() / 2 && this.stickId === null) {
      this.stickId = e.pointerId;
      this.ox = p.x;
      this.oy = p.y;
      this.stick = { ox: this.ox, oy: this.oy, x: this.ox, y: this.oy };
    } else {
      this.actionIds.add(e.pointerId);
    }
    this.latchNow();
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.stickId) return;
    const p = toStage(e.clientX, e.clientY);
    const dx = p.x - this.ox, dy = p.y - this.oy;
    this.cx = Math.max(-1, Math.min(1, dx / FULL));
    this.cy = Math.max(-1, Math.min(1, -dy / FULL));
    this.stick = { ox: this.ox, oy: this.oy, x: this.ox + this.cx * FULL, y: this.oy - this.cy * FULL };
    this.lastMoved = performance.now();
  }

  private up(e: PointerEvent): void {
    this.down.delete(e.pointerId);
    this.actionIds.delete(e.pointerId);
    this.leftIds.delete(e.pointerId);
    this.rightIds.delete(e.pointerId);
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.cx = 0;
      this.cy = 0;
      this.stick = null;
    }
  }

  private latchNow(): void {
    this.latch = { action: this.latch.action || this.actionIds.size > 0, tapL: this.latch.tapL || this.leftIds.size > 0, tapR: this.latch.tapR || this.rightIds.size > 0 };
  }

  /** Called once per sample, after the getters were read. */
  consume(): void {
    this.latch = { action: false, tapL: false, tapR: false };
  }

  get action(): boolean {
    return this.actionIds.size > 0 || this.latch.action;
  }

  get tapL(): boolean {
    return this.leftIds.size > 0 || this.latch.tapL;
  }

  get tapR(): boolean {
    return this.rightIds.size > 0 || this.latch.tapR;
  }

  /** Drop all held touches (layout change between start and run). */
  release(): void {
    this.consume();
    this.actionIds.clear();
    this.leftIds.clear();
    this.rightIds.clear();
    this.stickId = null;
    this.stick = null;
    this.cx = 0;
    this.cy = 0;
  }

  get stickActive(): boolean {
    return this.stickId !== null;
  }
}
