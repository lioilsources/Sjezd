// Tilt control (plan ch. 10.1): gravity vector in device coords -> screen coords -> roll / pitch.
// Angles beta/gamma are never used directly, they break in landscape.

import { forcedLandscape } from "./stage";

const D2R = Math.PI / 180;

export type Sensitivity = "low" | "mid" | "high";
export const ROLL_FULL: Record<Sensitivity, number> = { low: 28, mid: 22, high: 16 };
const PITCH_FULL = 14;
const ROLL_DEAD = 1.5;
const PITCH_DEAD = 3;
const TAU = 0.05;

interface OrientationCtor {
  requestPermission?: () => Promise<"granted" | "denied">;
}

export function screenAngle(): number {
  if (forcedLandscape()) return 90;
  const a = screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0;
  return ((a % 360) + 360) % 360;
}

/** Roll [rad] (right edge down = +) and pitch [rad] (top edge away = +) from beta/gamma [deg]. */
export function rollPitch(betaDeg: number, gammaDeg: number, angle: number): { roll: number; pitch: number } {
  const b = betaDeg * D2R, g = gammaDeg * D2R;
  const dx = Math.cos(b) * Math.sin(g);
  const dy = -Math.sin(b);
  const gz = -Math.cos(b) * Math.cos(g);
  let gx: number, gy: number;
  switch (angle) {
    case 90: gx = -dy; gy = dx; break;
    case 270: gx = dy; gy = -dx; break;
    case 180: gx = -dx; gy = -dy; break;
    default: gx = dx; gy = dy;
  }
  return { roll: Math.asin(Math.max(-1, Math.min(1, gx))), pitch: Math.atan2(-gz, -gy) };
}

/** Linear after the dead zone, clipped to ±1. */
export function curve(deg: number, dead: number, full: number): number {
  const a = Math.abs(deg);
  if (a <= dead) return 0;
  return Math.sign(deg) * Math.min(1, (a - dead) / (full - dead));
}

export class Gyro {
  enabled = false;
  denied = false;
  /** Filtered roll / pitch [rad]. */
  roll = 0;
  pitch = 0;
  roll0 = 0;
  pitch0 = 0;
  sensitivity: Sensitivity = "mid";
  private lastT = 0;
  private hasSample = false;
  samples = 0;

  constructor() {
    window.addEventListener("deviceorientation", (e) => this.onEvent(e));
  }

  static supported(): boolean {
    return typeof window !== "undefined" && "DeviceOrientationEvent" in window;
  }

  /** iOS requires requestPermission() from a tap. Resolves true when tilt can be used. */
  async enable(): Promise<boolean> {
    const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent;
    if (ctor?.requestPermission) {
      try {
        const r = await ctor.requestPermission();
        if (r !== "granted") {
          this.denied = true;
          return false;
        }
      } catch {
        this.denied = true;
        return false;
      }
    }
    this.enabled = true;
    return true;
  }

  needsPermission(): boolean {
    const ctor = (window as unknown as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent;
    return !!ctor?.requestPermission;
  }

  get live(): boolean {
    return this.enabled && this.hasSample;
  }

  private onEvent(e: DeviceOrientationEvent): void {
    if (e.beta === null || e.gamma === null) return;
    const { roll, pitch } = rollPitch(e.beta, e.gamma, screenAngle());
    const now = performance.now() / 1000;
    if (!this.hasSample) {
      this.roll = roll;
      this.pitch = pitch;
      this.hasSample = true;
    } else {
      const k = Math.min(1, (now - this.lastT) / TAU);
      this.roll += (roll - this.roll) * k;
      this.pitch += (pitch - this.pitch) * k;
    }
    this.lastT = now;
    this.samples++;
  }

  calibrate(): void {
    this.roll0 = this.roll;
    this.pitch0 = this.pitch;
  }

  cx(): number {
    return curve((this.roll - this.roll0) / D2R, ROLL_DEAD, ROLL_FULL[this.sensitivity]);
  }

  cy(): number {
    return curve((this.pitch - this.pitch0) / D2R, PITCH_DEAD, PITCH_FULL);
  }
}
