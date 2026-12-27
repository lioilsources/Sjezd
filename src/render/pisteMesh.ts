// Piste "Černá stěna" (plan ch. 13.1): snow with corduroy and sparkle, blue lines, ice plates, a slope with
// noise outside the groomed edge, gates, orange nets on posts, spruces, start hut, finish arch and stands.
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { PISTE, SNOW, type RGB } from "../data/look";
import { clamp } from "../sim/math";
import type { TrackFrame } from "../sim/track/frame";
import { surfaceY, type Gate } from "../sim/track/piste";
import { Geo, material, thin } from "./meshKit";
import { fbm, rng } from "./noise";
import { banner, corduroyNormal, netTexture, snowSparkle } from "./textures";
import { placeTrees, spruceMesh } from "./trees";
import { worldAt } from "./world";

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Lateral offsets of one slice: 13 inside the groomed width, 10 outside on each side (33 in all). */
function across(W: number): number[] {
  const e = W / 2;
  const out = [2, 4, 6, 9, 12, 15, 19, 25, 32, SNOW.side];
  const us: number[] = [];
  for (let i = out.length - 1; i >= 0; i--) us.push(-(e + out[i]));
  for (let i = 0; i <= 12; i++) us.push(-e + (W * i) / 12);
  for (const o of out) us.push(e + o);
  return us;
}

/** Terrain height: the cross-sloped plane, beyond the groomed edge a 3 m rise over 15 m, then noise. */
export function pisteHeight(frame: TrackFrame, s: number, u: number): number {
  const e = frame.prop("W", s) / 2;
  const y = surfaceY(frame, s, u);
  const d = Math.abs(u) - e;
  if (d <= 0) return y;
  const p = worldAt(frame, s, u, 0);
  const rise = SNOW.rise * smooth(Math.min(1, d / SNOW.riseOver));
  const wild = SNOW.noiseAmp * (0.5 + 0.5 * fbm(p.x / 70, p.z / 70, 4, 1)) * smooth(clamp((d - SNOW.riseOver) / 12, 0, 1));
  return y + rise + wild;
}

function surfaceMesh(scene: Scene, frame: TrackFrame): void {
  const g = new Geo();
  const ice = new Geo();
  const end = frame.length - 0.01;
  const ss: number[] = [];
  for (let s = 0; s < end; s += SNOW.slice) ss.push(s);
  ss.push(end);
  let prev: number[] | null = null;
  let prevIce: number[] | null = null;
  for (const s of ss) {
    const W = frame.prop("W", s), e = W / 2;
    const icy = frame.prop("grip", s) < 0.99;
    const row: number[] = [];
    const iceRow: number[] = [];
    for (const u of across(W)) {
      const y = pisteHeight(frame, s, u);
      const p = worldAt(frame, s, u, y);
      const d = Math.abs(u) - e;
      let c: RGB;
      if (d <= 0.01) c = SNOW.base;
      else if (d <= PISTE.netGap + 0.01) c = SNOW.deep;
      else {
        // baked shade: darker under the trees, lighter on open slope
        const n = 0.5 + 0.5 * fbm(p.x / 25, p.z / 25, 3, 4);
        c = mix(SNOW.deep, SNOW.shade, clamp((d - PISTE.treeMin) / 20, 0, 1) * (0.5 + 0.5 * n));
      }
      row.push(g.vertex(p, c, u, s));
      if (icy && d <= 0.01) iceRow.push(ice.vertex(p.add(new Vector3(0, 0.02, 0)), SNOW.ice, u, s, 0.55));
    }
    if (prev) for (let j = 0; j < row.length - 1; j++) g.quad(prev[j], prev[j + 1], row[j + 1], row[j]);
    if (prevIce && iceRow.length === prevIce.length) {
      for (let j = 0; j < iceRow.length - 1; j++) ice.quad(prevIce[j], prevIce[j + 1], iceRow[j + 1], iceRow[j]);
    }
    prev = row;
    prevIce = iceRow.length ? iceRow : null;
  }
  const snow = material(scene, "snow", { twoSided: true, specular: 0.05 });
  const sparkle = snowSparkle(scene);
  sparkle.uScale = sparkle.vScale = 0.5;
  snow.diffuseTexture = sparkle;
  const cord = corduroyNormal(scene);
  cord.level = 0.55;
  snow.bumpTexture = cord;
  g.build("piste", scene, snow);
  if (!ice.empty) {
    const im = material(scene, "icePlate", { specular: 0.7, color: [0.85, 0.92, 1] });
    im.specularPower = 48;
    im.alpha = 0.55;
    ice.build("icePlates", scene, im);
  }
}

/** Blue lines: dashed 2 m inside both edges (5 m dash per 10 m), and across the track at jump edges. */
function lines(scene: Scene, frame: TrackFrame, sFin: number): void {
  const g = new Geo();
  const strip = (s0: number, s1: number, u: (s: number) => number, w: number) => {
    let a: [number, number] | null = null;
    for (let s = s0; s <= s1 + 1e-6; s += 1) {
      const uc = u(s);
      const l = worldAt(frame, s, uc - w / 2, surfaceY(frame, s, uc - w / 2) + 0.012);
      const r = worldAt(frame, s, uc + w / 2, surfaceY(frame, s, uc + w / 2) + 0.012);
      const b: [number, number] = [g.vertex(l, SNOW.line), g.vertex(r, SNOW.line)];
      if (a) g.quad(a[0], a[1], b[1], b[0]);
      a = b;
    }
  };
  for (let s = 0; s < Math.min(sFin + 60, frame.length - 6); s += 10) {
    for (const side of [-1, 1]) strip(s, s + 5, (x) => side * (frame.prop("W", x) / 2 - 2), 0.14);
  }
  for (const seg of frame.segs) {
    if (!seg.lip) continue;
    const s = seg.s0 + seg.L - 0.6;
    const e = frame.prop("W", s) / 2;
    const row = (sv: number) => {
      const pts: number[] = [];
      for (let k = 0; k <= 12; k++) {
        const u = -e + (2 * e * k) / 12;
        pts.push(g.vertex(worldAt(frame, sv, u, surfaceY(frame, sv, u) + 0.015), SNOW.line));
      }
      return pts;
    };
    const a = row(s), b = row(s + 0.3);
    for (let k = 0; k < 12; k++) g.quad(a[k], a[k + 1], b[k + 1], b[k]);
  }
  const m = material(scene, "lines", { emissive: 0.35, twoSided: true });
  m.zOffset = -2;
  g.build("lines", scene, m);
}

function gatesMesh(scene: Scene, frame: TrackFrame, gates: Gate[]): void {
  const pole = CreateCylinder("gatePole", { diameter: 0.035, height: 1.8, tessellation: 6 }, scene);
  pole.material = material(scene, "gatePoleMat", { color: [0.95, 0.95, 0.95], emissive: 0.2 });
  const panels: Record<"red" | "blue", Mesh> = {
    red: CreateBox("gatePanelRed", { width: 0.75, height: 0.55, depth: 0.01 }, scene),
    blue: CreateBox("gatePanelBlue", { width: 0.75, height: 0.55, depth: 0.01 }, scene),
  };
  panels.red.material = material(scene, "gateRedMat", { color: PISTE.gateRed, emissive: 0.25, twoSided: true });
  panels.blue.material = material(scene, "gateBlueMat", { color: PISTE.gateBlue, emissive: 0.25, twoSided: true });
  const poles: { p: Vector3; yaw: number }[] = [];
  const flags: Record<"red" | "blue", { p: Vector3; yaw: number }[]> = { red: [], blue: [] };
  gates.forEach((gt, i) => {
    const yaw = -frame.sample(gt.s).psi;
    for (const side of [-1, 1]) {
      const u = gt.u + side * (gt.half + 0.4);
      const y = surfaceY(frame, gt.s, u);
      for (const o of [-0.375, 0.375]) poles.push({ p: worldAt(frame, gt.s, u + o, y + 0.9), yaw });
      flags[i % 2 === 0 ? "red" : "blue"].push({ p: worldAt(frame, gt.s, u, y + 1.45), yaw });
    }
  });
  thin(pole, poles);
  thin(panels.red, flags.red);
  thin(panels.blue, flags.blue);
}

function netsMesh(scene: Scene, frame: TrackFrame): void {
  const g = new Geo();
  const posts: { p: Vector3 }[] = [];
  const white: RGB = [1, 1, 1];
  for (const side of [-1, 1]) {
    let a: [number, number] | null = null;
    for (let s = 0; s < frame.length; s += 2) {
      const u = side * (frame.prop("W", s) / 2 + PISTE.netGap);
      const y = pisteHeight(frame, s, u);
      const b: [number, number] = [g.vertex(worldAt(frame, s, u, y), white, s, 0), g.vertex(worldAt(frame, s, u, y + PISTE.netH), white, s, PISTE.netH)];
      if (a) g.quad(a[0], b[0], b[1], a[1]);
      a = b;
      if (s % PISTE.netPost < 2) posts.push({ p: worldAt(frame, s, u, y + 0.9) });
    }
  }
  const m = material(scene, "netMat", { color: PISTE.netColor, emissive: 0.3, twoSided: true });
  m.diffuseTexture = netTexture(scene);
  m.useAlphaFromDiffuseTexture = true;
  m.diffuseColor = Color3.White();
  m.emissiveColor = new Color3(PISTE.netColor[0], PISTE.netColor[1], PISTE.netColor[2]).scale(0.3);
  g.build("nets", scene, m);
  const post = CreateCylinder("netPost", { diameter: 0.06, height: 1.8, tessellation: 5 }, scene);
  post.material = material(scene, "netPostMat", { color: [0.25, 0.25, 0.28] });
  thin(post, posts);
}

function treesAlong(scene: Scene, frame: TrackFrame): void {
  const r = rng(77);
  const at: { p: Vector3; h: number; yaw: number }[] = [];
  for (const side of [-1, 1]) {
    for (let s = 0; s < frame.length; ) {
      const forest = PISTE.forest.includes(frame.segAt(s).name);
      const rows = forest ? 4 : 2;
      for (let k = 0; k < rows; k++) {
        if (!forest && r() < 0.35) continue;
        const e = frame.prop("W", s) / 2;
        const d = PISTE.treeMin + k * (forest ? 4.5 : 8) + r() * 3;
        const u = side * (e + PISTE.netGap + d);
        if (Math.abs(u) > e + SNOW.side - 2) continue;
        const sj = Math.min(frame.length - 1, Math.max(0, s + (r() - 0.5) * 2));
        const h = (forest ? 8 : 6) + r() * 5;
        at.push({ p: worldAt(frame, sj, u, pisteHeight(frame, sj, u) - 0.3), h, yaw: r() * 6.28 });
      }
      s += (forest ? PISTE.treeStepForest : PISTE.treeStep) * (0.7 + r() * 0.6);
    }
  }
  placeTrees(spruceMesh(scene), at);
}

function startAndFinish(scene: Scene, frame: TrackFrame, sFin: number): void {
  const wood = material(scene, "hut", { color: [0.55, 0.32, 0.2] });
  const roof = material(scene, "hutRoof", { color: [0.85, 0.15, 0.12] });
  const red = material(scene, "finRed", { color: PISTE.gateRed, emissive: 0.2 });
  const grey = material(scene, "stand", { color: [0.55, 0.58, 0.64] });
  const box = (w: number, h: number, d: number, m: StandardMaterial, s: number, u: number, up: number) => {
    const b = CreateBox("deco", { width: w, height: h, depth: d }, scene);
    b.position = worldAt(frame, s, u, surfaceY(frame, s, u) + up);
    b.rotation.y = -frame.sample(s).psi;
    b.material = m;
    b.isPickable = false;
    b.freezeWorldMatrix();
    return b;
  };
  // start hut beside the start and the start wand posts
  const e0 = frame.prop("W", 1) / 2;
  box(3, 2.6, 3, wood, 2, -(e0 + 2.5), 1.3);
  box(3.4, 0.4, 3.4, roof, 2, -(e0 + 2.5), 2.8);
  box(0.12, 1.1, 0.12, red, 0.5, -0.6, 0.55);
  box(0.12, 1.1, 0.12, red, 0.5, 0.6, 0.55);
  // finish arch with a banner, three-step stands on both sides past the line
  const W = frame.prop("W", sFin);
  for (const side of [-1, 1]) box(0.5, 5.5, 0.5, red, sFin, side * (W / 2 + 1), 2.75);
  box(W + 2.5, 0.4, 0.5, red, sFin, 0, 5.6);
  const sign = CreatePlane("finBanner", { width: W * 0.7, height: W * 0.7 * 0.25, sideOrientation: 2 }, scene);
  sign.position = worldAt(frame, sFin, 0, surfaceY(frame, sFin, 0) + 4.6);
  sign.rotation.y = -frame.sample(sFin).psi;
  const sm = material(scene, "finBannerMat", { emissive: 0.6 });
  sm.diffuseTexture = banner(scene, "bnSjezd", "SJEZD", "#c8202a", "#ffffff");
  sign.material = sm;
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) box(18, 1 + k, 2.2, grey, sFin + 14, side * (W / 2 + 7 + k * 2.2), (1 + k) / 2);
  }
  // banners on the nets before the finish
  const bm = [
    banner(scene, "bnOlin", "olin.now", "#1c3f8f", "#ffffff"),
    banner(scene, "bnSjezd2", "SJEZD", "#ffffff", "#c8202a"),
  ].map((tex, i) => {
    const m = material(scene, `bn${i}`, { emissive: 0.5, twoSided: true });
    m.diffuseTexture = tex;
    return m;
  });
  const spots: { p: Vector3; yaw: number }[][] = [[], []];
  let i = 0;
  for (let s = sFin - 120; s < Math.min(sFin + 30, frame.length - 2); s += 14, i++) {
    for (const side of [-1, 1]) {
      const u = side * (frame.prop("W", s) / 2 + PISTE.netGap - 0.05);
      spots[i % 2].push({ p: worldAt(frame, s, u, pisteHeight(frame, s, u) + 0.7), yaw: -frame.sample(s).psi + Math.PI / 2 });
    }
  }
  bm.forEach((m, k) => {
    const pl = CreatePlane(`netBanner${k}`, { width: 4, height: 1, sideOrientation: 2 }, scene);
    pl.material = m;
    thin(pl, spots[k]);
  });
}

export function buildPiste(scene: Scene, frame: TrackFrame, gates: Gate[], sFin: number): void {
  surfaceMesh(scene, frame);
  lines(scene, frame, sFin);
  gatesMesh(scene, frame, gates);
  netsMesh(scene, frame);
  treesAlong(scene, frame);
  startAndFinish(scene, frame, sFin);
}
