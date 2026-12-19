// Grey ice trough (M1): flat-shaded ice with 5 m bands, roof ribs as lines, simple ground.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateLineSystem } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { Scene } from "@babylonjs/core/scene";
import type { TrackFrame } from "../sim/track/frame";
import { sectionAt, sliceStations, type ShapePoint } from "./troughShape";
import { basisAt, type Basis } from "./world";

const RIB_STEP = 2.0;
const SHOULDER = 2.0;

const place = (b: Basis, lat: number, h: number) => b.c.add(b.r.scale(lat)).addInPlace(b.n.scale(h));

class FlatMesh {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color3): void {
    const base = this.positions.length / 3;
    for (const p of [a, b, c, d]) {
      this.positions.push(p.x, p.y, p.z);
      this.colors.push(col.r, col.g, col.b, 1);
    }
    this.indices.push(base, base + 3, base + 2, base, base + 2, base + 1);
  }

  build(name: string, scene: Scene): Mesh {
    const vd = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(this.positions, this.indices, normals);
    vd.positions = this.positions;
    vd.indices = this.indices;
    vd.normals = normals;
    vd.colors = this.colors;
    const mesh = new Mesh(name, scene);
    vd.applyToMesh(mesh);
    const mat = new StandardMaterial(`${name}Mat`, scene);
    mat.specularColor = Color3.Black();
    mat.backFaceCulling = false;
    mat.twoSidedLighting = true;
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}

function iceColor(s: number, a: ShapePoint, b: ShapePoint, wall: boolean, clock: number, sFin: number): Color3 {
  if (Math.abs(s - clock) < 0.5 || Math.abs(s - sFin) < 0.5) return new Color3(0.85, 0.15, 0.12);
  const band = Math.floor(s / 5) % 2 === 0;
  if (wall) return band ? new Color3(0.62, 0.66, 0.72) : new Color3(0.5, 0.54, 0.6);
  // steeper ice is bluer, so the wall height reads without textures
  const k = Math.min(1, (a.beta + b.beta) / 2 / 1.6);
  const base = band ? 0.96 : 0.82;
  return new Color3(base - 0.34 * k, base - 0.18 * k, Math.min(1, base + 0.03));
}

export function buildTrough(scene: Scene, frame: TrackFrame, sFin: number): void {
  const ice = new FlatMesh();
  const deck = new FlatMesh();
  const grey = new Color3(0.56, 0.58, 0.6);
  const ss = sliceStations(frame);
  let a = sectionAt(frame, ss[0]);
  let pa = basisAt(frame, ss[0]);
  let va = a.pts.map((p) => place(pa, p.lat, p.h));
  for (let i = 1; i < ss.length; i++) {
    const b = sectionAt(frame, ss[i]);
    const pb = basisAt(frame, ss[i]);
    const vb = b.pts.map((p) => place(pb, p.lat, p.h));
    const sMid = (a.s + b.s) / 2;
    const last = a.pts.length - 1;
    for (let j = 0; j < last; j++) {
      ice.quad(va[j], va[j + 1], vb[j + 1], vb[j], iceColor(sMid, a.pts[j], a.pts[j + 1], j === 0 || j === last - 1, frame.recipe.clock, sFin));
    }
    // concrete shoulders outside the wall tops
    const la = va[0].subtract(pa.r.scale(SHOULDER)), lb = vb[0].subtract(pb.r.scale(SHOULDER));
    const ra = va[last].add(pa.r.scale(SHOULDER)), rb = vb[last].add(pb.r.scale(SHOULDER));
    deck.quad(la, va[0], vb[0], lb, grey);
    deck.quad(va[last], ra, rb, vb[last], grey);
    a = b;
    pa = pb;
    va = vb;
  }
  ice.build("ice", scene);
  deck.build("deck", scene);

  // roof ribs over the turns: from the lip over the track down to the inner wall
  const ribs: Vector3[][] = [];
  for (let s = 0; s < frame.length; s += RIB_STEP) {
    if (frame.bank(s) <= 0.3) continue;
    const c = sectionAt(frame, s);
    const bs = basisAt(frame, s);
    const p0 = c.lip, p1 = { lat: c.lip.lat * 0.35, h: c.lip.h + 1.0 }, p2 = { lat: -c.out * 1.0, h: 2.4 };
    const rib: Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, u = 1 - t;
      rib.push(place(bs, u * u * p0.lat + 2 * u * t * p1.lat + t * t * p2.lat, u * u * p0.h + 2 * u * t * p1.h + t * t * p2.h));
    }
    rib.push(place(bs, -c.out * 1.0, 0.55));
    ribs.push(rib);
  }
  const lines = CreateLineSystem("ribs", { lines: ribs }, scene);
  lines.color = new Color3(0.22, 0.26, 0.32);
  lines.isPickable = false;
  lines.freezeWorldMatrix();

  // finish gate
  const bf = basisAt(frame, sFin);
  const red = new StandardMaterial("iceFinish", scene);
  red.diffuseColor = new Color3(0.85, 0.12, 0.1);
  red.emissiveColor = new Color3(0.25, 0.02, 0.02);
  const bar = (w: number, h: number, lat: number, y: number) => {
    const box = CreateBox("iceFin", { width: w, height: h, depth: 0.2 }, scene);
    box.position = place(bf, lat, y);
    box.rotation.y = -frame.sample(sFin).psi;
    box.material = red;
    box.isPickable = false;
    box.freezeWorldMatrix();
  };
  bar(2.6, 0.5, 0, 2.9);
  bar(0.15, 3.1, -1.2, 1.55);
  bar(0.15, 3.1, 1.2, 1.55);

  buildGround(scene, frame);
}

/** Coarse ground that stays below every part of the track (the Kruh stands on a bridge). */
function buildGround(scene: Scene, frame: TrackFrame): void {
  const CELL = 12, MARGIN = 180;
  const pts: Vector3[] = [];
  for (let s = 0; s < frame.length; s += 4) pts.push(basisAt(frame, s).c);
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const x0 = Math.min(...xs) - MARGIN, z0 = Math.min(...zs) - MARGIN;
  const nx = Math.ceil((Math.max(...xs) + MARGIN - x0) / CELL), nz = Math.ceil((Math.max(...zs) + MARGIN - z0) / CELL);
  const height = (x: number, z: number): number => {
    let h = Infinity, near = Infinity, nearY = 0;
    for (const p of pts) {
      const d = Math.hypot(p.x - x, p.z - z);
      h = Math.min(h, p.y - 3 + 0.8 * Math.max(0, d - 2 * CELL));
      if (d < near) {
        near = d;
        nearY = p.y;
      }
    }
    return Math.min(h, nearY + 10);
  };
  const grid: Vector3[][] = [];
  for (let i = 0; i <= nx; i++) {
    const row: Vector3[] = [];
    for (let k = 0; k <= nz; k++) {
      const x = x0 + i * CELL, z = z0 + k * CELL;
      row.push(new Vector3(x, height(x, z), z));
    }
    grid.push(row);
  }
  const ground = new FlatMesh();
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      const c = (i + k) % 2 ? new Color3(0.72, 0.76, 0.78) : new Color3(0.68, 0.73, 0.75);
      ground.quad(grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k + 1], c);
    }
  }
  ground.build("ground", scene);
}

