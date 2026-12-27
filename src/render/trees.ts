// Low-poly spruce (plan ch. 13.1): three stacked cones with snowy tips and a trunk, one mesh for thin instances.
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { PISTE, type RGB } from "../data/look";
import { Geo, material, thin } from "./meshKit";

const SEG = 9;

function cone(g: Geo, y0: number, y1: number, r: number, low: RGB, tip: RGB): void {
  for (let i = 0; i < SEG; i++) {
    const a0 = (i / SEG) * 2 * Math.PI, a1 = ((i + 1) / SEG) * 2 * Math.PI;
    const p0 = new Vector3(Math.cos(a0) * r, y0, Math.sin(a0) * r);
    const p1 = new Vector3(Math.cos(a1) * r, y0, Math.sin(a1) * r);
    const top = new Vector3(0, y1, 0);
    // flat-shaded facet: snow on the upper half, needles below
    const mid0 = Vector3.Lerp(p0, top, 0.55), mid1 = Vector3.Lerp(p1, top, 0.55);
    g.flatQuad(p0, p1, mid1, mid0, low);
    const a = g.vertex(mid0, tip), b = g.vertex(mid1, tip), c = g.vertex(top, tip);
    g.idx.push(a, c, b);
    // underside
    const u0 = g.vertex(p0, low), u1 = g.vertex(p1, low), uc = g.vertex(new Vector3(0, y0 + 0.2, 0), low);
    g.idx.push(u0, u1, uc);
  }
}

/** Spruce of height 1 (scale per instance), origin at the foot of the trunk. */
export function spruceMesh(scene: Scene): Mesh {
  const g = new Geo();
  const green = PISTE.spruce, snow = PISTE.spruceSnow, trunk = PISTE.trunk;
  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * 2 * Math.PI, a1 = ((i + 1) / 4) * 2 * Math.PI, r = 0.035;
    g.flatQuad(new Vector3(Math.cos(a0) * r, 0, Math.sin(a0) * r), new Vector3(Math.cos(a1) * r, 0, Math.sin(a1) * r),
      new Vector3(Math.cos(a1) * r, 0.2, Math.sin(a1) * r), new Vector3(Math.cos(a0) * r, 0.2, Math.sin(a0) * r), trunk);
  }
  const dark: RGB = [green[0] * 0.8, green[1] * 0.8, green[2] * 0.8];
  cone(g, 0.12, 0.6, 0.3, dark, snow);
  cone(g, 0.38, 0.82, 0.23, green, snow);
  cone(g, 0.6, 1.0, 0.15, green, snow);
  const m = material(scene, "spruce", { twoSided: true });
  return g.build("spruce", scene, m);
}

export function placeTrees(mesh: Mesh, at: { p: Vector3; h: number; yaw: number }[]): void {
  thin(mesh, at.map((t) => ({ p: t.p, yaw: t.yaw, s: new Vector3(t.h * 0.95, t.h, t.h * 0.95) })));
}
