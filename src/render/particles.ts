// Particles (plan ch. 11): snow spray when skidding and braking on the piste, ice chips on a wall touch
// and while stabilising in the trough. One small round texture drawn in code, no assets.
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { PointParticleEmitter } from "@babylonjs/core/Particles/EmitterTypes/pointParticleEmitter";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import "@babylonjs/core/Particles/particleSystemComponent";
import type { Scene } from "@babylonjs/core/scene";
import { PARTICLES } from "../data/feel";

function dotTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("dot", { width: 32, height: 32 }, scene, false);
  const c = tex.getContext() as CanvasRenderingContext2D;
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.5, "rgba(255,255,255,0.7)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 32, 32);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

function system(name: string, scene: Scene, tex: DynamicTexture, cap: number): { ps: ParticleSystem; em: PointParticleEmitter } {
  const ps = new ParticleSystem(name, cap, scene);
  ps.particleTexture = tex;
  ps.emitter = Vector3.Zero();
  const em = ps.createPointEmitter(new Vector3(-1, 1, 0), new Vector3(1, 1, 0));
  ps.gravity = new Vector3(0, -9.81, 0);
  ps.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  ps.emitRate = 0;
  ps.start();
  return { ps, em };
}

export class Particles {
  private snow: { ps: ParticleSystem; em: PointParticleEmitter };
  private ice: { ps: ParticleSystem; em: PointParticleEmitter };
  private lastHits = 0;
  private iceAcc = 0;

  constructor(scene: Scene) {
    const tex = dotTexture(scene);
    this.snow = system("snow", scene, tex, PARTICLES.capacity);
    const s = this.snow.ps;
    s.minSize = 0.04;
    s.maxSize = 0.14;
    s.minLifeTime = 0.35;
    s.maxLifeTime = 0.8;
    s.minEmitPower = 2;
    s.maxEmitPower = 5;
    s.color1 = new Color4(1, 1, 1, 0.95);
    s.color2 = new Color4(0.86, 0.92, 1, 0.85);
    s.colorDead = new Color4(1, 1, 1, 0);
    this.ice = system("ice", scene, tex, PARTICLES.capacity / 2);
    const i = this.ice.ps;
    i.minSize = 0.015;
    i.maxSize = 0.05;
    i.minLifeTime = 0.2;
    i.maxLifeTime = 0.5;
    i.minEmitPower = 1.5;
    i.maxEmitPower = 4;
    i.color1 = new Color4(0.85, 0.95, 1, 1);
    i.color2 = new Color4(0.7, 0.85, 1, 0.9);
    i.colorDead = new Color4(0.8, 0.9, 1, 0);
  }

  /**
   * Piste: spray from the skis, thrown outward to the side the skier slides towards.
   * at = contact point ahead of the eye, fwd/right = travel basis, side = +1 right.
   */
  ski(at: Vector3, fwd: Vector3, right: Vector3, v: number, skid: number, brake: number, side: number): void {
    const rate = Math.min(PARTICLES.sprayMax, (PARTICLES.sprayPerSkidV * skid + PARTICLES.sprayPerBrakeV * brake) * v);
    this.snow.ps.emitRate = rate;
    (this.snow.ps.emitter as Vector3).copyFrom(at);
    const out = right.scale(side || 1);
    this.snow.em.direction1 = out.scale(0.6).add(fwd.scale(0.5)).addInPlace(Vector3.Up().scale(0.9));
    this.snow.em.direction2 = out.scale(1.4).add(fwd.scale(-0.2)).addInPlace(Vector3.Up().scale(1.6));
    this.ice.ps.manualEmitCount = 0;
  }

  /** Trough: a burst at the wall that was touched, and a steady trickle while stabilising. */
  sled(at: Vector3, fwd: Vector3, side: Vector3, up: Vector3, hits: number, hitV: number, stab: boolean, dt: number): void {
    this.snow.ps.emitRate = 0;
    (this.ice.ps.emitter as Vector3).copyFrom(at);
    const dirSide = side.scale(hitV >= 0 ? 1 : -1);
    this.ice.em.direction1 = dirSide.scale(-0.5).add(fwd.scale(0.6)).addInPlace(up.scale(0.4));
    this.ice.em.direction2 = dirSide.scale(0.5).add(fwd.scale(1.2)).addInPlace(up.scale(1.2));
    // the ice system is emitted by hand: Babylon ignores emitRate once manualEmitCount was used
    if (hits > this.lastHits) this.iceAcc += PARTICLES.chipsPerHitV * Math.abs(hitV);
    this.lastHits = hits;
    if (stab) this.iceAcc += PARTICLES.chipsStab * dt;
    const n = Math.floor(this.iceAcc);
    this.iceAcc -= n;
    this.ice.ps.manualEmitCount = n;
  }

  /** Stop emitting (menu, ready, a new run). */
  idle(): void {
    this.snow.ps.emitRate = 0;
    this.ice.ps.manualEmitCount = 0;
    this.iceAcc = 0;
    this.lastHits = 0;
  }
}
