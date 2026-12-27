// Small helpers for code-built meshes: a geometry builder, unlit-ish materials and thin instances.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { RGB } from "../data/look";

export class Geo {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly uv: number[] = [];
  readonly idx: number[] = [];

  vertex(p: Vector3, c: RGB | Color3, u = 0, v = 0, a = 1): number {
    const i = this.pos.length / 3;
    this.pos.push(p.x, p.y, p.z);
    if (c instanceof Color3) this.col.push(c.r, c.g, c.b, a);
    else this.col.push(c[0], c[1], c[2], a);
    this.uv.push(u, v);
    return i;
  }

  /** Quad a-b-c-d, wound for a left-handed scene viewed from the side the normal points to. */
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, d, c, a, c, b);
  }

  /** Separate vertices per quad (flat-shaded low-poly look). */
  flatQuad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: RGB | Color3, uv?: [number, number, number, number, number, number, number, number]): void {
    const u = uv ?? [0, 0, 1, 0, 1, 1, 0, 1];
    const i = this.vertex(a, col, u[0], u[1]);
    this.vertex(b, col, u[2], u[3]);
    this.vertex(c, col, u[4], u[5]);
    this.vertex(d, col, u[6], u[7]);
    this.quad(i, i + 1, i + 2, i + 3);
  }

  get empty(): boolean {
    return this.idx.length === 0;
  }

  build(name: string, scene: Scene, mat: StandardMaterial): Mesh {
    const vd = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(this.pos, this.idx, normals);
    vd.positions = this.pos;
    vd.indices = this.idx;
    vd.normals = normals;
    vd.colors = this.col;
    vd.uvs = this.uv;
    const mesh = new Mesh(name, scene);
    vd.applyToMesh(mesh);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.freezeWorldMatrix();
    return mesh;
  }
}

export function material(scene: Scene, name: string, opts: { color?: RGB; emissive?: number; specular?: number; twoSided?: boolean } = {}): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  const c = opts.color ?? [1, 1, 1];
  m.diffuseColor = new Color3(c[0], c[1], c[2]);
  m.emissiveColor = m.diffuseColor.scale(opts.emissive ?? 0);
  const sp = opts.specular ?? 0;
  m.specularColor = new Color3(sp, sp, sp);
  if (opts.twoSided) {
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
  }
  return m;
}

/** Place a mesh many times with one draw call. */
export function thin(mesh: Mesh, items: { p: Vector3; yaw?: number; s?: Vector3 | number; q?: Quaternion }[]): void {
  const buf = new Float32Array(items.length * 16);
  const m = new Matrix();
  items.forEach((it, i) => {
    const sc = it.s === undefined ? Vector3.One() : typeof it.s === "number" ? new Vector3(it.s, it.s, it.s) : it.s;
    const q = it.q ?? Quaternion.RotationYawPitchRoll(it.yaw ?? 0, 0, 0);
    Matrix.ComposeToRef(sc, q, it.p, m);
    m.copyToArray(buf, i * 16);
  });
  mesh.thinInstanceSetBuffer("matrix", buf, 16, true);
  mesh.isPickable = false;
  mesh.thinInstanceRefreshBoundingInfo(false);
}
