// First-person camera for the skier (plan ch. 11, M0: no shake).
import { Camera } from "@babylonjs/core/Cameras/camera";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { Pose } from "../game/session";
import { lerp } from "../sim/math";
import type { TrackFrame } from "../sim/track/frame";
import { basisAt, worldAt } from "../render/world";

export interface SkiCamProfile {
  eyeUp: number;
  eyeTuck: number;
  roll: number;
  fov0: number;
  fov1: number;
  shiftCx: number;
  tuckPitchDeg: number;
}

export const SKI_CAM: SkiCamProfile = { eyeUp: 1.55, eyeTuck: 1.05, roll: 0.6, fov0: 78, fov1: 14, shiftCx: 0.1, tuckPitchDeg: 6 };

export class CameraRig {
  readonly cam: UniversalCamera;
  calm = false;

  constructor(scene: Scene) {
    this.cam = new UniversalCamera("eye", new Vector3(0, 2, -5), scene);
    this.cam.inputs.clear();
    this.cam.minZ = 0.05;
    this.cam.maxZ = 3000;
    // FOV in the plan is horizontal: keep it stable across aspect ratios.
    this.cam.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
  }

  update(frame: TrackFrame, p: Pose, prof: SkiCamProfile = SKI_CAM): void {
    const b0 = basisAt(frame, p.s);
    const b12 = basisAt(frame, Math.min(p.s + 12, frame.length - 1));
    const right = b0.r;
    const eyeH = lerp(prof.eyeUp, prof.eyeTuck, p.post);
    const eye = worldAt(frame, p.s, p.u, p.y + eyeH).add(right.scale(prof.shiftCx * p.cx));
    // velocity direction: heading psi relative to the axis (+ right)
    let vdir = b0.f.scale(Math.cos(p.psi)).add(right.scale(Math.sin(p.psi)));
    if (p.air) {
      const horiz = new Vector3(vdir.x, 0, vdir.z).normalize().scale(p.vh);
      vdir = horiz.add(new Vector3(0, p.vy, 0));
    }
    vdir.normalize();
    const dir = b12.f.scale(0.7).add(vdir.scale(0.3)).normalize();
    // tuck tilts the view down
    const pitch = ((prof.tuckPitchDeg * Math.PI) / 180) * p.post;
    const d = dir.subtract(Vector3.Up().scale(Math.sin(pitch))).normalize();
    const camRight = Vector3.Cross(Vector3.Up(), d).normalize();
    const roll = prof.roll * p.lean * (this.calm ? 0.5 : 1);
    this.cam.upVector = Vector3.Up().scale(Math.cos(roll)).add(camRight.scale(Math.sin(roll)));
    this.cam.position.copyFrom(eye);
    this.cam.setTarget(eye.add(d));
    const fovDeg = prof.fov0 + prof.fov1 * (p.v / 45) ** 2;
    this.cam.fov = (fovDeg * Math.PI) / 180;
  }
}
