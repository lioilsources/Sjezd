// Grey piste (M0): flat-shaded strip with 10 m bands, gates as boxes, nets as lines.
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateLineSystem } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Scene } from "@babylonjs/core/scene";
import type { TrackFrame } from "../sim/track/frame";
import { surfaceY, type Gate } from "../sim/track/piste";
import { worldAt } from "./world";

const SLICE = 2.0;
const NET_GAP = 4.0;

/** Lateral profile: relative positions and extra height above the cross-sloped surface. */
function profile(W: number): { u: number; rise: number; zone: number }[] {
  const e = W / 2;
  const out: { u: number; rise: number; zone: number }[] = [];
  out.push({ u: -(e + 40), rise: 7, zone: 3 }, { u: -(e + 19), rise: 3, zone: 3 }, { u: -(e + NET_GAP), rise: 0, zone: 2 });
  for (let i = 0; i <= 8; i++) out.push({ u: -e + (W * i) / 8, rise: 0, zone: 1 });
  out.push({ u: e + NET_GAP, rise: 0, zone: 2 }, { u: e + 19, rise: 3, zone: 3 }, { u: e + 40, rise: 7, zone: 3 });
  return out;
}

function quadColor(frame: TrackFrame, s: number, zone: number, uMid: number): Color4 {
  if (zone === 1 || (zone === 2 && Math.abs(uMid) <= frame.prop("W", s) / 2)) {
    const band = Math.floor(s / 10) % 2 === 0;
    const ice = frame.prop("grip", s) < 0.99;
    const lip = frame.segAt(s).lip;
    if (lip) return band ? new Color4(0.78, 0.86, 1.0, 1) : new Color4(0.66, 0.76, 0.95, 1);
    if (ice) return band ? new Color4(0.8, 0.88, 0.97, 1) : new Color4(0.7, 0.8, 0.92, 1);
    return band ? new Color4(0.95, 0.95, 0.97, 1) : new Color4(0.84, 0.85, 0.89, 1);
  }
  if (zone === 2) return new Color4(0.72, 0.74, 0.79, 1);
  return new Color4(0.5, 0.56, 0.55, 1);
}

export function buildPiste(scene: Scene, frame: TrackFrame, gates: Gate[], sFin: number): void {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const end = frame.length - 0.01;
  const rows: { s: number; pts: Vector3[]; zones: number[]; us: number[] }[] = [];
  const ss: number[] = [];
  for (let s = 0; s < end; s += SLICE) ss.push(s);
  ss.push(end);
  for (const s of ss) {
    const W = frame.prop("W", s);
    const prof = profile(W);
    const edgeL = surfaceY(frame, s, -(W / 2 + NET_GAP));
    const edgeR = surfaceY(frame, s, W / 2 + NET_GAP);
    const pts = prof.map((p) => {
      let y: number;
      if (p.zone === 3) y = (p.u < 0 ? edgeL : edgeR) + p.rise;
      else y = surfaceY(frame, s, p.u);
      return worldAt(frame, s, p.u, y);
    });
    rows.push({ s, pts, zones: prof.map((p) => p.zone), us: prof.map((p) => p.u) });
  }
  for (let r = 0; r < rows.length - 1; r++) {
    const a = rows[r], b = rows[r + 1];
    const sMid = (a.s + b.s) / 2;
    for (let j = 0; j < a.pts.length - 1; j++) {
      const zone = Math.max(a.zones[j], a.zones[j + 1]);
      const c = quadColor(frame, sMid, zone, (a.us[j] + a.us[j + 1]) / 2);
      const base = positions.length / 3;
      for (const p of [a.pts[j], a.pts[j + 1], b.pts[j + 1], b.pts[j]]) {
        positions.push(p.x, p.y, p.z);
        colors.push(c.r, c.g, c.b, 1);
      }
      // Left-handed, viewed from above: a(j) -> b(j) -> b(j+1) is clockwise from above.
      indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
    }
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.colors = colors;
  const mesh = new Mesh("piste", scene);
  vd.applyToMesh(mesh);
  const mat = new StandardMaterial("snow", scene);
  mat.specularColor = Color3.Black();
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.freezeWorldMatrix();

  // gates: red / blue alternating, a panel on each side of the gate
  const red = new StandardMaterial("gateRed", scene);
  red.diffuseColor = new Color3(0.85, 0.12, 0.1);
  red.emissiveColor = new Color3(0.25, 0.02, 0.02);
  const blue = new StandardMaterial("gateBlue", scene);
  blue.diffuseColor = new Color3(0.1, 0.25, 0.85);
  blue.emissiveColor = new Color3(0.02, 0.05, 0.25);
  gates.forEach((g, i) => {
    for (const side of [-1, 1]) {
      const u = g.u + side * (g.half + 0.4);
      const y = surfaceY(frame, g.s, u);
      const box = CreateBox(`gate${i}${side}`, { width: 0.8, height: 1.4, depth: 0.08 }, scene);
      box.position = worldAt(frame, g.s, u, y + 0.9);
      box.rotation.y = -frame.sample(g.s).psi;
      box.material = i % 2 === 0 ? red : blue;
      box.isPickable = false;
      box.freezeWorldMatrix();
    }
  });

  // nets: orange top line and posts every 5 m at W/2 + 4 m
  const lines: Vector3[][] = [];
  for (const side of [-1, 1]) {
    const top: Vector3[] = [];
    for (let s = 0; s < frame.length; s += 5) {
      const u = side * (frame.prop("W", s) / 2 + NET_GAP);
      const y = surfaceY(frame, s, u);
      const p0 = worldAt(frame, s, u, y);
      const p1 = worldAt(frame, s, u, y + 1.6);
      lines.push([p0, p1]);
      top.push(p1);
    }
    lines.push(top);
  }
  const net = CreateLineSystem("nets", { lines }, scene);
  net.color = new Color3(1.0, 0.45, 0.05);
  net.isPickable = false;

  // finish line banner
  const W = frame.prop("W", sFin);
  const fin = CreateBox("finish", { width: W + 2, height: 1.2, depth: 0.2 }, scene);
  fin.position = worldAt(frame, sFin, 0, surfaceY(frame, sFin, 0) + 4.5);
  fin.rotation.y = -frame.sample(sFin).psi;
  fin.material = red;
  for (const side of [-1, 1]) {
    const post = CreateBox("finPost", { width: 0.3, height: 5, depth: 0.3 }, scene);
    const u = side * (W / 2 + 1);
    post.position = worldAt(frame, sFin, u, surfaceY(frame, sFin, u) + 2.5);
    post.material = red;
  }
}
