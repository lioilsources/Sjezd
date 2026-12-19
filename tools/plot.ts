// npm run plot: plan view of both tracks as SVG files in run/.
import { mkdirSync, writeFileSync } from "node:fs";
import { CERNA_STENA } from "../src/data/tracks/cernaStena";
import { KOTLINA } from "../src/data/tracks/kotlina";
import { TrackFrame } from "../src/sim/track/frame";

mkdirSync("run", { recursive: true });
for (const recipe of [CERNA_STENA, KOTLINA]) {
  const f = new TrackFrame(recipe);
  // plan view: start on top, travel direction down, left of travel = right on paper
  const at = (s: number) => {
    const p = f.sample(Math.min(s, f.length - 0.01));
    return { x: p.zLeft, y: p.x };
  };
  const all = [];
  for (let s = 0; s <= f.length; s += 2) all.push(at(s));
  const x0 = Math.min(...all.map((p) => p.x)) - 40, x1 = Math.max(...all.map((p) => p.x)) + 80;
  const y0 = Math.min(...all.map((p) => p.y)) - 30, y1 = Math.max(...all.map((p) => p.y)) + 30;
  const k = (x1 - x0) / 60;
  const segs = f.segs.map((g) => {
    const pts = [];
    for (let s = g.s0; s < g.s1; s += 1) pts.push(at(s));
    pts.push(at(g.s1));
    const m = at((g.s0 + g.s1) / 2);
    const kap = f.kappa((g.s0 + g.s1) / 2);
    const color = kap === 0 ? "#667" : kap > 0 ? "#c33" : "#36c";
    return `<polyline points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="${(k / 2).toFixed(2)}"/>` +
      `<text x="${(m.x + k).toFixed(1)}" y="${m.y.toFixed(1)}" font-size="${(k * 1.4).toFixed(1)}" font-family="sans-serif">${g.name}</text>`;
  });
  const marks = [recipe.clock, f.sOf(recipe.finish)].map(at).map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${k.toFixed(1)}" fill="#2a2"/>`);
  const w = x1 - x0, h = y1 - y0;
  const path = `run/plot-${recipe.id}.svg`;
  writeFileSync(path, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" width="${(w * 2).toFixed(0)}" height="${(h * 2).toFixed(0)}"><rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff"/>${segs.join("")}${marks.join("")}</svg>\n`);
  console.log(`${path}  length ${f.length.toFixed(1)} m, drop to finish ${(-f.yc(f.sOf(recipe.finish))).toFixed(1)} m`);
}
