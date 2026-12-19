// Touch source (plan ch. 10.2): left thumb floating stick (full deflection 70 px), right thumb action.
// In tilt mode any touch is the action. Two-finger double tap = restart.
// Coordinates are stage coordinates (see stage.ts, forced landscape).

import { stageWidth, toStage } from "./stage";

const FULL = 70;

export class Touch {
  /** "stick": left stick + right action; "tap": every touch is the action (tilt mode). */
  layout: "stick" | "tap" = "stick";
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
    if (this.down.size === 2) {
      const now = performance.now();
      if (now - this.lastTwo < 450) {
        this.lastTwo = 0;
        this.onRestart();
        return;
      }
      this.lastTwo = now;
    }
    const p = toStage(e.clientX, e.clientY);
    this.onTap(p.x, p.y);
    if (this.layout === "stick" && p.x < stageWidth() / 2 && this.stickId === null) {
      this.stickId = e.pointerId;
      this.ox = p.x;
      this.oy = p.y;
      this.stick = { ox: this.ox, oy: this.oy, x: this.ox, y: this.oy };
    } else {
      this.actionIds.add(e.pointerId);
    }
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
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.cx = 0;
      this.cy = 0;
      this.stick = null;
    }
  }

  get action(): boolean {
    return this.actionIds.size > 0;
  }

  get stickActive(): boolean {
    return this.stickId !== null;
  }
}
