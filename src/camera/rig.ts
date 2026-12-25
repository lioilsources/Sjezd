// First-person camera for all four disciplines (plan ch. 11): FOV, roll, shake, compression, wall jolt.
import { Camera } from "@babylonjs/core/Cameras/camera";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { DisciplineId, SledId } from "../data/disciplines";
import { COMPRESSION, JOLT, SHAKE } from "../data/feel";
import type { Live, Pose } from "../game/run";
import { G } from "../sim/const";
import { clamp, lerp } from "../sim/math";
import type { TrackFrame } from "../sim/track/frame";
import { basisAt, surfaceOf, worldAt } from "../render/world";

export interface SkiCamProfile {
  eyeUp: number;
  eyeTuck: number;
  roll: number;
  fov0: number;
  fov1: number;
  shiftCx: number;
  tuckPitchDeg: number;
}

/** Portrait: look a little down so the horizon sits in the upper part of the tall screen. */
const PORTRAIT_PITCH = (12 * Math.PI) / 180;

export const SKI_CAM: SkiCamProfile = { eyeUp: 1.55, eyeTuck: 1.05, roll: 0.6, fov0: 78, fov1: 14, shiftCx: 0.1, tuckPitchDeg: 6 };

export interface SledCamProfile {
  /** Eye height along the surface normal, normal and aero posture [m]. */
  eye: number;
  eyeAero: number;
  /** Share of the wall angle that rolls the horizon. */
  roll: number;
  fov0: number;
  fov1: number;
  /** View pitch in the aero posture [deg], + = up. */
  aeroPitchDeg: number;
}

export const SLED_CAM: Readonly<Record<SledId, SledCamProfile>> = {
  bob: { eye: 0.62, eyeAero: 0.56, roll: 0.85, fov0: 80, fov1: 12, aeroPitchDeg: 0 },
  skeleton: { eye: 0.16, eyeAero: 0.11, roll: 0.9, fov0: 85, fov1: 15, aeroPitchDeg: -6 },
  sane: { eye: 0.28, eyeAero: 0.28, roll: 0.9, fov0: 82, fov1: 14, aeroPitchDeg: 14 },
};
const SLED_SHIFT_CX = 0.04;

/** Per-frame feel state handed to the rig; null = still picture (menu, shots before the start). */
export interface FeelFrame {
  live: Live;
  d: DisciplineId;
  /** Render time step [s], 0 while paused or frozen. */
  dt: number;
}

export class CameraRig {
  readonly cam: UniversalCamera;
  calm = false;
  /** Edge blur after a wall touch, 0..1 (read by the HUD). */
  blur = 0;
  private phase = 0;
  private drop = 0;

  constructor(scene: Scene) {
    this.cam = new UniversalCamera("eye", new Vector3(0, 2, -5), scene);
    this.cam.inputs.clear();
    this.cam.minZ = 0.05;
    this.cam.maxZ = 3000;
    this.fitFov();
  }

  /**
   * FOV in the plan is horizontal for landscape. In portrait the same angle is used vertically,
   * otherwise a narrow screen would need a fisheye vertical angle.
   */
  private fitFov(): boolean {
    const e = this.cam.getScene().getEngine();
    const portrait = e.getRenderHeight() > e.getRenderWidth();
    this.cam.fovMode = portrait ? Camera.FOVMODE_VERTICAL_FIXED : Camera.FOVMODE_HORIZONTAL_FIXED;
    return portrait;
  }

  /**
   * Shake offset (side, up) [m] and angle [rad]: amplitude shake * v * roughness, 18-35 Hz with speed.
   * Off in the calm camera and in flight.
   */
  private shake(p: Pose, f: FeelFrame | null): { x: number; y: number; a: number } {
    if (!f || this.calm || p.air) return { x: 0, y: 0, a: 0 };
    const rough = SHAKE.rough[f.d] * (f.live.grip < 1 ? SHAKE.iceRough : 1);
    const amp = SHAKE.perV * p.v * rough;
    const hz = lerp(SHAKE.fMin, SHAKE.fMax, clamp(p.v / 40, 0, 1));
    this.phase = (this.phase + hz * f.dt) % 1000;
    const k = 2 * Math.PI * this.phase;
    const x = amp * (0.6 * Math.sin(k) + 0.4 * Math.sin(1.37 * k + 1.3));
    const y = amp * (0.55 * Math.sin(1.13 * k + 0.4) + 0.45 * Math.sin(1.71 * k + 2.1));
    return { x, y, a: SHAKE.angPerM * amp * Math.sin(0.83 * k + 0.7) };
  }

  update(frame: TrackFrame, p: Pose, prof: SkiCamProfile = SKI_CAM, f: FeelFrame | null = null): void {
    const portrait = this.fitFov();
    const b0 = basisAt(frame, p.s);
    const b12 = basisAt(frame, Math.min(p.s + 12, frame.length - 1));
    const right = b0.r;
    // compression above 1.5 G lowers the eye (smoothed), none in flight
    const g = f && !p.air ? f.live.aN / G : 1;
    const dropTgt = COMPRESSION.maxDrop * clamp((g - COMPRESSION.fromG) / (COMPRESSION.fullG - COMPRESSION.fromG), 0, 1);
    if (f) this.drop += (dropTgt - this.drop) * Math.min(1, f.dt / COMPRESSION.tau);
    const sh = this.shake(p, f);
    const eyeH = lerp(prof.eyeUp, prof.eyeTuck, p.post) - this.drop + sh.y;
    const eye = worldAt(frame, p.s, p.lat, p.y + eyeH).add(right.scale(prof.shiftCx * p.cx + sh.x));
    // velocity direction: heading psi relative to the axis (+ right)
    let vdir = b0.f.scale(Math.cos(p.psi)).add(right.scale(Math.sin(p.psi)));
    if (p.air) {
      const horiz = new Vector3(vdir.x, 0, vdir.z).normalize().scale(p.vh);
      vdir = horiz.add(new Vector3(0, p.vy, 0));
    }
    vdir.normalize();
    const dir = b12.f.scale(0.7).add(vdir.scale(0.3)).normalize();
    // tuck tilts the view down
    const pitch = ((prof.tuckPitchDeg * Math.PI) / 180) * p.post + (portrait ? PORTRAIT_PITCH : 0);
    const d = dir.subtract(Vector3.Up().scale(Math.sin(pitch))).normalize();
    const camRight = Vector3.Cross(Vector3.Up(), d).normalize();
    const roll = prof.roll * p.lean * (this.calm ? 0.5 : 1) + sh.a;
    this.blur = 0;
    this.cam.upVector = Vector3.Up().scale(Math.cos(roll)).add(camRight.scale(Math.sin(roll)));
    this.cam.position.copyFrom(eye);
    this.cam.setTarget(eye.add(d));
    const fovDeg = prof.fov0 + prof.fov1 * (p.v / 45) ** 2;
    this.cam.fov = (fovDeg * Math.PI) / 180;
  }

  updateSled(frame: TrackFrame, p: Pose, id: SledId, f: FeelFrame | null = null): void {
    const prof = SLED_CAM[id];
    const portrait = this.fitFov();
    const { pos, up, b } = surfaceOf(frame, p, true);
    const eye = pos.add(up.scale(lerp(prof.eye, prof.eyeAero, p.post)));
    // direction to the right along the ice surface
    const side = b.r.scale(Math.cos(p.beta)).addInPlace(b.n.scale(Math.sin(p.beta)));
    const sh = this.shake(p, f);
    // wall touch: a damped sideways jolt away from the wall, plus a short edge blur
    let jolt = 0;
    this.blur = 0;
    if (f && f.live.hitAge < 1.5) {
      const age = f.live.hitAge;
      const amp = Math.min(JOLT.max, JOLT.perV * Math.abs(f.live.hitV));
      if (!this.calm) jolt = -Math.sign(f.live.hitV) * amp * Math.exp(-age / JOLT.decay) * Math.cos(2 * Math.PI * JOLT.freq * age);
      if (age < JOLT.blurT) this.blur = Math.min(1, JOLT.blurPerV * Math.abs(f.live.hitV)) * (1 - age / JOLT.blurT);
    }
    eye.addInPlace(side.scale(SLED_SHIFT_CX * p.cx + sh.x + jolt)).addInPlace(up.scale(sh.y));
    const vdir = b.f.scale(Math.cos(p.psi)).addInPlace(side.scale(Math.sin(p.psi)));
    const ahead = basisAt(frame, Math.min(p.s + 12, frame.length - 1)).f;
    const dir = ahead.scale(0.7).addInPlace(vdir.scale(0.3)).normalize();
    const roll = prof.roll * p.beta * (this.calm ? 0.5 : 1) + sh.a;
    const camUp = b.n.scale(Math.cos(roll)).subtractInPlace(b.r.scale(Math.sin(roll)));
    const pitch = ((prof.aeroPitchDeg * Math.PI) / 180) * p.post - (portrait ? PORTRAIT_PITCH : 0);
    const d = dir.add(camUp.scale(Math.tan(pitch))).normalize();
    this.cam.upVector = camUp;
    this.cam.position.copyFrom(eye);
    this.cam.setTarget(eye.add(d));
    this.cam.fov = ((prof.fov0 + prof.fov1 * (p.v / 45) ** 2) * Math.PI) / 180;
  }
}
