// Ice trough "Kotlina" (plan ch. 13.2): glossy ice with grooves, concrete shell and shoulders, supports down to
// the ground, roofs with ribs and panels over the turns, lights, turn signs and distance boards, start house,
// finish gate, and a snowy ground with spruces below the track (the Kruh stands on a bridge).
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Scene } from "@babylonjs/core/scene";
import { ICE, type RGB } from "../data/look";
import type { TrackFrame } from "../sim/track/frame";
import { Geo, material, thin } from "./meshKit";
import { fbm, rng } from "./noise";
import { concrete, iceColor, iceNormal } from "./textures";
import { placeTrees, spruceMesh } from "./trees";
import { sectionAt, sliceStations, type Section, type ShapePoint } from "./troughShape";
import { basisAt, type Basis } from "./world";

const SHOULDER = 2.0;

const place = (b: Basis, lat: number, h: number) => b.c.add(b.r.scale(lat)).addInPlace(b.n.scale(h));
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Shell point: the section offset outward (away from the ice) by ICE.shell. */
function shellPts(pts: ShapePoint[]): { lat: number; h: number }[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const tl = b.lat - a.lat, th = b.h - a.h;
    const l = Math.hypot(tl, th) || 1;
    // left-to-right order: the outward normal points down / out of the trough
    return { lat: p.lat + (th / l) * ICE.shell, h: p.h - (tl / l) * ICE.shell };
  });
}

function iceAndShell(scene: Scene, frame: TrackFrame, sFin: number, sections: { s: number; c: Section; b: Basis }[]): void {
  const ice = new Geo();
  const shell = new Geo();
  const red: RGB = [0.85, 0.15, 0.12];
  let prevIce: number[] | null = null;
  let prevShell: number[] | null = null;
  let shellS = -99;
  for (const { s, c, b } of sections) {
    const straight = frame.bank(s) < 0.05;
    const stripe = straight && s % 5 < 0.6;
    const line = Math.abs(s - frame.recipe.clock) < 0.4 || Math.abs(s - sFin) < 0.4;
    const row: number[] = [];
    let arc = 0;
    c.pts.forEach((p, j) => {
      if (j > 0) arc += Math.hypot(p.lat - c.pts[j - 1].lat, p.h - c.pts[j - 1].h);
      const wallTop = j === 0 || j === c.pts.length - 1;
      // steeper ice is bluer, so the wall height reads at speed
      let col = mix(ICE.base, ICE.wall, Math.min(1, p.beta / 1.6));
      if (wallTop) col = ICE.wall;
      if (stripe) col = mix(col, ICE.stripe, 0.6);
      if (line) col = red;
      row.push(ice.vertex(place(b, p.lat, p.h), col, arc, s));
    });
    if (prevIce) for (let j = 0; j < row.length - 1; j++) ice.quad(prevIce[j], prevIce[j + 1], row[j + 1], row[j]);
    prevIce = row;
    // shell under the ice plus the wall-top caps and the 2 m concrete shoulders, every 2 m (and the last slice)
    if (prevShell && s - shellS < 2 && s < sections[sections.length - 1].s) continue;
    shellS = s;
    const sp = shellPts(c.pts);
    const first = c.pts[0], last = c.pts[c.pts.length - 1];
    const ring = [
      { lat: first.lat - SHOULDER, h: first.h },
      ...sp,
      { lat: last.lat + SHOULDER, h: last.h },
    ];
    const srow: number[] = [];
    let sarc = 0;
    ring.forEach((p, j) => {
      if (j > 0) sarc += Math.hypot(p.lat - ring[j - 1].lat, p.h - ring[j - 1].h);
      srow.push(shell.vertex(place(b, p.lat, p.h), ICE.concrete, sarc / 2, s / 2));
    });
    // shoulder tops: from the shoulder edge to the wall top
    const capL = [shell.vertex(place(b, first.lat - SHOULDER, first.h + 0.001), ICE.concrete, 0, s / 2), shell.vertex(place(b, first.lat, first.h + 0.001), ICE.concrete, 1, s / 2)];
    const capR = [shell.vertex(place(b, last.lat, last.h + 0.001), ICE.concrete, 0, s / 2), shell.vertex(place(b, last.lat + SHOULDER, last.h + 0.001), ICE.concrete, 1, s / 2)];
    const all = [...srow, ...capL, ...capR];
    if (prevShell) {
      const n = srow.length;
      for (let j = 0; j < n - 1; j++) shell.quad(prevShell[j], prevShell[j + 1], all[j + 1], all[j]);
      shell.quad(prevShell[n], prevShell[n + 1], all[n + 1], all[n]);
      shell.quad(prevShell[n + 2], prevShell[n + 3], all[n + 3], all[n + 2]);
    }
    prevShell = all;
  }
  const im = material(scene, "iceMat", { specular: 0.85, twoSided: true });
  im.specularPower = 64;
  const ic = iceColor(scene);
  ic.uScale = ic.vScale = 0.25;
  im.diffuseTexture = ic;
  const inrm = iceNormal(scene);
  inrm.level = 0.45;
  im.bumpTexture = inrm;
  ice.build("ice", scene, im);
  const cm = material(scene, "concreteMat", { twoSided: true });
  cm.diffuseTexture = concrete(scene);
  shell.build("shell", scene, cm);
}

/** Roof over the turns: ribs every 2 m from the lip over the track down to the inner side, panels between. */
function roofs(scene: Scene, frame: TrackFrame): void {
  const ribs = new Geo();
  const panels = new Geo();
  let prev: Vector3[] | null = null;
  let prevS = -99;
  for (let s = 0; s < frame.length; s += ICE.rib) {
    if (frame.bank(s) <= ICE.roofBank) {
      prev = null;
      continue;
    }
    const c = sectionAt(frame, s);
    const bs = basisAt(frame, s);
    const p0 = { lat: c.lip.lat, h: c.lip.h + 0.3 }, p1 = { lat: c.lip.lat * 0.35, h: c.lip.h + 1.4 }, p2 = { lat: -c.out * 1.4, h: 2.6 };
    const curve: Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10, u = 1 - t;
      curve.push(place(bs, u * u * p0.lat + 2 * u * t * p1.lat + t * t * p2.lat, u * u * p0.h + 2 * u * t * p1.h + t * t * p2.h));
    }
    const foot = place(bs, -c.out * 1.4, 0.55);
    // rib: a flat strip seen from below and above, plus the leg on the inner side
    const half = bs.f.scale(0.07);
    const pts = [...curve, foot];
    for (let k = 0; k < pts.length - 1; k++) {
      ribs.flatQuad(pts[k].subtract(half), pts[k + 1].subtract(half), pts[k + 1].add(half), pts[k].add(half), ICE.ribColor);
    }
    if (prev && s - prevS <= ICE.rib + 1e-6) {
      for (let k = 0; k < curve.length - 1; k++) {
        const a = panels.vertex(prev[k], ICE.panel), b = panels.vertex(prev[k + 1], ICE.panel);
        const cc = panels.vertex(curve[k + 1], ICE.panel), d = panels.vertex(curve[k], ICE.panel);
        panels.quad(a, b, cc, d);
      }
    }
    prev = curve;
    prevS = s;
  }
  ribs.build("ribs", scene, material(scene, "ribMat", { twoSided: true, specular: 0.2 }));
  const pm = material(scene, "panelMat", { twoSided: true, specular: 0.6, emissive: 0.2 });
  pm.alpha = ICE.panelAlpha;
  panels.build("panels", scene, pm);
}

/** One atlas for the turn signs (K1-K9) and the distance boards (100 m steps). */
function labels(scene: Scene, frame: TrackFrame, sFin: number): void {
  const signs: { s: number; text: string; kind: "turn" | "board" }[] = [];
  for (const seg of frame.segs) if (seg.kind === "T") signs.push({ s: seg.s0, text: seg.name.split(" ")[0], kind: "turn" });
  for (let s = 100; s < sFin; s += ICE.board) signs.push({ s, text: `${s}`, kind: "board" });
  const COLS = 4, CW = 256, CH = 128;
  const rows = Math.ceil(signs.length / COLS);
  const tex = new DynamicTexture("labels", { width: COLS * CW, height: rows * CH }, scene, true);
  const cx = tex.getContext() as CanvasRenderingContext2D;
  signs.forEach((g, i) => {
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH;
    cx.fillStyle = g.kind === "turn" ? "#173a7a" : "#ffffff";
    cx.fillRect(x + 4, y + 4, CW - 8, CH - 8);
    cx.fillStyle = g.kind === "turn" ? "#ffffff" : "#173a7a";
    cx.font = "bold 84px system-ui, sans-serif";
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillText(g.text, x + CW / 2, y + CH / 2 + 4);
  });
  tex.update(true);
  const g = new Geo();
  signs.forEach((sg, i) => {
    const c = sectionAt(frame, sg.s);
    const b = basisAt(frame, sg.s);
    // on the outer shoulder of turns, on the left shoulder of straights, facing the rider
    const side = c.out || -1;
    const top = side > 0 ? c.pts[c.pts.length - 1] : c.pts[0];
    const base = place(b, top.lat + side * 1.2, top.h + 0.4);
    const w = sg.kind === "turn" ? 1.6 : 1.2, h = w / 2;
    const r = b.r.scale(w / 2), up = Vector3.Up().scale(h);
    const u0 = (i % COLS) / COLS, u1 = u0 + 1 / COLS;
    const v1 = 1 - Math.floor(i / COLS) / rows, v0 = v1 - 1 / rows;
    const white: RGB = [1, 1, 1];
    const a = g.vertex(base.subtract(r), white, u0, v0), bb = g.vertex(base.add(r), white, u1, v0);
    const cc = g.vertex(base.add(r).add(up), white, u1, v1), d = g.vertex(base.subtract(r).add(up), white, u0, v1);
    g.idx.push(a, cc, bb, a, d, cc);
  });
  const m = material(scene, "labelMat", { emissive: 0.6, twoSided: true });
  m.diffuseTexture = tex;
  g.build("labels", scene, m);
}

/** Lights every 6 m on the shoulders, supports every 12 m down to the ground. */
function fittings(scene: Scene, frame: TrackFrame, ground: (x: number, z: number) => number): void {
  const lights: { p: Vector3 }[] = [];
  const legs: { p: Vector3; s: Vector3 }[] = [];
  for (let s = 0; s < frame.length; s += ICE.lightStep) {
    const c = sectionAt(frame, s);
    const b = basisAt(frame, s);
    for (const top of [c.pts[0], c.pts[c.pts.length - 1]]) {
      const side = Math.sign(top.lat) || 1;
      lights.push({ p: place(b, top.lat + side * 0.3, top.h + 0.08) });
    }
    if (s % ICE.support < ICE.lightStep) {
      const bottom = place(b, 0, -ICE.shell - 0.1);
      const g = ground(bottom.x, bottom.z);
      const h = bottom.y - g;
      if (h > 0.3) legs.push({ p: new Vector3(bottom.x, g + h / 2, bottom.z), s: new Vector3(0.5, h, 0.5) });
    }
  }
  const lamp = CreateBox("lamp", { width: 0.1, height: 0.05, depth: 0.22 }, scene);
  const lm = material(scene, "lampMat", { color: ICE.light, emissive: 1 });
  lm.disableLighting = true;
  lamp.material = lm;
  thin(lamp, lights);
  const leg = CreateBox("leg", { size: 1 }, scene);
  const cm = material(scene, "legMat");
  cm.diffuseTexture = concrete(scene);
  leg.material = cm;
  thin(leg, legs);
}

function startAndFinish(scene: Scene, frame: TrackFrame, sFin: number): void {
  const wood = material(scene, "iceHut", { color: [0.55, 0.32, 0.2] });
  const roof = material(scene, "iceHutRoof", { color: [0.2, 0.3, 0.5] });
  const red = material(scene, "iceFinish", { color: [0.85, 0.12, 0.1], emissive: 0.25 });
  const box = (w: number, h: number, d: number, m: typeof wood, s: number, lat: number, y: number) => {
    const b = basisAt(frame, s);
    const bx = CreateBox("iceDeco", { width: w, height: h, depth: d }, scene);
    bx.position = place(b, lat, y);
    bx.rotation.y = -frame.sample(s).psi;
    bx.material = m;
    bx.isPickable = false;
    bx.freezeWorldMatrix();
  };
  // start house: two side walls and a roof over the first metres
  box(0.4, 2.8, 8, wood, 4, -2.6, 1.0);
  box(0.4, 2.8, 8, wood, 4, 2.6, 1.0);
  box(6, 0.3, 9, roof, 4, 0, 2.5);
  // finish gate
  box(2.6, 0.5, 0.2, red, sFin, 0, 2.9);
  box(0.15, 3.1, 0.2, red, sFin, -1.2, 1.55);
  box(0.15, 3.1, 0.2, red, sFin, 1.2, 1.55);
}

/** Ground below the track: nearest track height minus 1.5 m, smoothed, plus noise; spruces away from the track. */
function groundAndTrees(scene: Scene, frame: TrackFrame): (x: number, z: number) => number {
  const CELL = 10, MARGIN = 200;
  const pts: Vector3[] = [];
  for (let s = 0; s < frame.length; s += 3) pts.push(basisAt(frame, s).c);
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const x0 = Math.min(...xs) - MARGIN, z0 = Math.min(...zs) - MARGIN;
  const nx = Math.ceil((Math.max(...xs) + MARGIN - x0) / CELL), nz = Math.ceil((Math.max(...zs) + MARGIN - z0) / CELL);
  const near = (x: number, z: number): { h: number; d: number } => {
    let h = Infinity, d = Infinity, nearY = 0;
    for (const p of pts) {
      const dd = Math.hypot(p.x - x, p.z - z);
      // the lowest nearby track part wins, so the ground passes under the Kruh bridge
      h = Math.min(h, p.y - 1.5 - ICE.shell + 0.25 * Math.max(0, dd - 12));
      if (dd < d) {
        d = dd;
        nearY = p.y;
      }
    }
    return { h: Math.min(h, nearY + 6), d };
  };
  const heights: number[][] = [];
  const dist: number[][] = [];
  for (let i = 0; i <= nx; i++) {
    heights.push([]);
    dist.push([]);
    for (let k = 0; k <= nz; k++) {
      const x = x0 + i * CELL, z = z0 + k * CELL;
      const n = near(x, z);
      heights[i].push(n.h + fbm(x / 60, z / 60, 3, 8) * 2.5 * Math.min(1, Math.max(0, (n.d - 10) / 20)));
      dist[i].push(n.d);
    }
  }
  const ground = (x: number, z: number): number => {
    const fi = Math.max(0, Math.min(nx - 1e-6, (x - x0) / CELL)), fk = Math.max(0, Math.min(nz - 1e-6, (z - z0) / CELL));
    const i = Math.floor(fi), k = Math.floor(fk), ti = fi - i, tk = fk - k;
    const a = heights[i][k] + (heights[i + 1][k] - heights[i][k]) * ti;
    const b = heights[i][k + 1] + (heights[i + 1][k + 1] - heights[i][k + 1]) * ti;
    return a + (b - a) * tk;
  };
  const g = new Geo();
  const ids: number[][] = [];
  for (let i = 0; i <= nx; i++) {
    ids.push([]);
    for (let k = 0; k <= nz; k++) {
      const x = x0 + i * CELL, z = z0 + k * CELL;
      const shade = 0.5 + 0.5 * fbm(x / 30, z / 30, 3, 2);
      ids[i].push(g.vertex(new Vector3(x, heights[i][k], z), mix(ICE.ground, [0.8, 0.85, 0.93], shade * 0.6), x / 2, z / 2));
    }
  }
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) g.quad(ids[i][k], ids[i][k + 1], ids[i + 1][k + 1], ids[i + 1][k]);
  const gm = material(scene, "groundMat", { twoSided: true, specular: 0.04 });
  g.build("ground", scene, gm);
  // spruces: scattered where the ground is at least 9 m from the track
  const r = rng(99);
  const trees: { p: Vector3; h: number; yaw: number }[] = [];
  for (let n = 0; n < 4000 && trees.length < 450; n++) {
    const fi = r() * nx, fk = r() * nz;
    const i = Math.floor(fi), k = Math.floor(fk);
    const d = dist[i][k];
    if (d < 9 || d > 160) continue;
    if (r() > 0.25 + 0.6 * Math.max(0, fbm(fi / 6, fk / 6, 2, 5))) continue;
    const x = x0 + fi * CELL, z = z0 + fk * CELL;
    trees.push({ p: new Vector3(x, ground(x, z) - 0.3, z), h: 6 + r() * 6, yaw: r() * 6.28 });
  }
  placeTrees(spruceMesh(scene), trees);
  return ground;
}

export function buildTrough(scene: Scene, frame: TrackFrame, sFin: number): void {
  const sections = sliceStations(frame).map((s) => ({ s, c: sectionAt(frame, s), b: basisAt(frame, s) }));
  iceAndShell(scene, frame, sFin, sections);
  roofs(scene, frame);
  labels(scene, frame, sFin);
  const ground = groundAndTrees(scene, frame);
  fittings(scene, frame, ground);
  startAndFinish(scene, frame, sFin);
}
