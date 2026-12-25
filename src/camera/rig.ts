// First-person camera for all four disciplines (plan ch. 11, no shake yet).
import { Camera } from "@babylonjs/core/Cameras/camera";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { SledId } from "../data/disciplines";
import type { Pose } from "../game/run";
import { lerp } from "../sim/math";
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

export class CameraRig {
  readonly cam: UniversalCamera;
  calm = false;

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

  update(frame: TrackFrame, p: Pose, prof: SkiCamProfile = SKI_CAM): void {
    const portrait = this.fitFov();
    const b0 = basisAt(frame, p.s);
    const b12 = basisAt(frame, Math.min(p.s + 12, frame.length - 1));
    const right = b0.r;
    const eyeH = lerp(prof.eyeUp, prof.eyeTuck, p.post);
    const eye = worldAt(frame, p.s, p.lat, p.y + eyeH).add(right.scale(prof.shiftCx * p.cx));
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
    const roll = prof.roll * p.lean * (this.calm ? 0.5 : 1);
    this.cam.upVector = Vector3.Up().scale(Math.cos(roll)).add(camRight.scale(Math.sin(roll)));
    this.cam.position.copyFrom(eye);
    this.cam.setTarget(eye.add(d));
    const fovDeg = prof.fov0 + prof.fov1 * (p.v / 45) ** 2;
    this.cam.fov = (fovDeg * Math.PI) / 180;
  }

  updateSled(frame: TrackFrame, p: Pose, id: SledId): void {
    const prof = SLED_CAM[id];
    const portrait = this.fitFov();
    const { pos, up, b } = surfaceOf(frame, p, true);
    const eye = pos.add(up.scale(lerp(prof.eye, prof.eyeAero, p.post)));
    // direction to the right along the ice surface
    const side = b.r.scale(Math.cos(p.beta)).addInPlace(b.n.scale(Math.sin(p.beta)));
    eye.addInPlace(side.scale(SLED_SHIFT_CX * p.cx));
    const vdir = b.f.scale(Math.cos(p.psi)).addInPlace(side.scale(Math.sin(p.psi)));
    const ahead = basisAt(frame, Math.min(p.s + 12, frame.length - 1)).f;
    const dir = ahead.scale(0.7).addInPlace(vdir.scale(0.3)).normalize();
    const roll = prof.roll * p.beta * (this.calm ? 0.5 : 1);
    const camUp = b.n.scale(Math.cos(roll)).subtractInPlace(b.r.scale(Math.sin(roll)));
    const pitch = ((prof.aeroPitchDeg * Math.PI) / 180) * p.post - (portrait ? PORTRAIT_PITCH : 0);
    const d = dir.add(camUp.scale(Math.tan(pitch))).normalize();
    this.cam.upVector = camUp;
    this.cam.position.copyFrom(eye);
    this.cam.setTarget(eye.add(d));
    this.cam.fov = ((prof.fov0 + prof.fov1 * (p.v / 45) ** 2) * Math.PI) / 180;
  }
}
