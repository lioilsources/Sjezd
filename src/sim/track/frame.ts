// TrackFrame: axis of the track built once from a recipe (plan ch. 4.3, refsim Frame).
import { D2R, DS } from "../const";
import { clamp, lerp } from "../math";
import type { PropKey, RecipeSeg, TrackRecipe } from "./recipe";

export interface Seg {
  src: RecipeSeg;
  kind: "S" | "T";
  name: string;
  L: number;
  g0: number;
  g1: number;
  s0: number;
  s1: number;
  /** Signed max curvature (turns only). */
  kmax: number;
  R: number;
  ramp: number;
  lip: boolean;
}

export interface AxisSample {
  x: number;
  y: number;
  /** Lateral coordinate, + = left of the start direction. */
  zLeft: number;
  psi: number;
}

export class TrackFrame {
  readonly recipe: TrackRecipe;
  readonly segs: Seg[] = [];
  readonly length: number;
  readonly xs: number[];
  readonly ys: number[];
  readonly zs: number[];
  readonly psis: number[];
  private i = 0;

  constructor(recipe: TrackRecipe) {
    this.recipe = recipe;
    let s = 0.0;
    let prevG1: number | null = null;
    for (const src of recipe.segs) {
      let L: number;
      let kmax = 0;
      let R = 0;
      let ramp = 0;
      if (src.kind === "T") {
        const dpsi = Math.abs(src.deg) * D2R;
        const arc = src.R * dpsi;
        if (!(arc > src.ramp)) throw new Error(`turn ${src.name} shorter than its transition`);
        L = arc + src.ramp;
        kmax = src.deg >= 0 ? 1.0 / src.R : -1.0 / src.R;
        R = src.R;
        ramp = src.ramp;
      } else {
        L = src.L;
      }
      if (prevG1 !== null && Math.abs(prevG1 - src.g[0]) >= 1e-9) throw new Error(`slope discontinuity at ${src.name}`);
      prevG1 = src.g[1];
      const seg: Seg = {
        src, kind: src.kind, name: src.name, L, g0: src.g[0], g1: src.g[1],
        s0: s, s1: s + L, kmax, R, ramp, lip: !!src.lip,
      };
      s += L;
      this.segs.push(seg);
    }
    this.length = s;
    // Axis integration (midpoint rule), exactly as refsim Frame.__init__.
    const n = Math.ceil(s / DS) + 1;
    this.xs = new Array(n).fill(0);
    this.ys = new Array(n).fill(0);
    this.zs = new Array(n).fill(0);
    this.psis = new Array(n).fill(0);
    let x = 0.0, y = 0.0, z = 0.0, psi = 0.0;
    for (let i = 0; i < n; i++) {
      this.xs[i] = x;
      this.ys[i] = y;
      this.zs[i] = z;
      this.psis[i] = psi;
      const sm = Math.min(i * DS + DS / 2, this.length - 1e-6);
      const th = this.theta(sm);
      const psiMid = psi + (this.kappa(sm) * DS) / 2;
      x += Math.cos(th) * Math.cos(psiMid) * DS;
      z += Math.cos(th) * Math.sin(psiMid) * DS;
      y -= Math.sin(th) * DS;
      psi += this.kappa(sm) * DS;
    }
  }

  segIndex(s: number): number {
    s = clamp(s, 0.0, this.length - 1e-6);
    let i = this.i;
    const segs = this.segs;
    while (segs[i].s1 <= s) i++;
    while (segs[i].s0 > s) i--;
    this.i = i;
    return i;
  }

  segAt(s: number): Seg {
    return this.segs[this.segIndex(s)];
  }

  kappa(s: number): number {
    const seg = this.segAt(s);
    if (seg.kind !== "T") return 0.0;
    const d = s - seg.s0;
    const Lr = seg.ramp;
    const L = seg.L;
    let f: number;
    if (d < Lr) f = d / Lr;
    else if (d > L - Lr) f = (L - d) / Lr;
    else f = 1.0;
    return seg.kmax * f;
  }

  /** b = |kappa|·R of the current turn, 0..1 (trough only). */
  bank(s: number): number {
    const seg = this.segAt(s);
    if (seg.kind !== "T") return 0.0;
    return clamp(Math.abs(this.kappa(s)) * seg.R, 0.0, 1.0);
  }

  theta(s: number): number {
    const seg = this.segAt(s);
    const f = (clamp(s, seg.s0, seg.s1) - seg.s0) / seg.L;
    return lerp(seg.g0, seg.g1, f) * D2R;
  }

  dtheta(s: number): number {
    const seg = this.segAt(s);
    return ((seg.g1 - seg.g0) * D2R) / seg.L;
  }

  private propOf(seg: Seg, key: PropKey): number {
    const v = seg.src[key];
    return v === undefined ? this.recipe.defaults[key] : v;
  }

  /** Segment property with linear blend ±blend/2 around segment boundaries. */
  prop(key: PropKey, s: number, blend = 20.0): number {
    const i = this.segIndex(s);
    const seg = this.segs[i];
    const v = this.propOf(seg, key);
    const h = blend / 2.0;
    if (s - seg.s0 < h && i > 0) {
      const pv = this.propOf(this.segs[i - 1], key);
      return lerp(pv, v, 0.5 + (s - seg.s0) / blend);
    }
    if (seg.s1 - s < h && i < this.segs.length - 1) {
      const nv = this.propOf(this.segs[i + 1], key);
      return lerp(v, nv, 0.5 - (seg.s1 - s) / blend);
    }
    return v;
  }

  yc(s: number): number {
    const f = clamp(s, 0.0, this.length - 1e-6) / DS;
    const i = Math.trunc(f);
    if (i >= this.ys.length - 1) return this.ys[this.ys.length - 1];
    return lerp(this.ys[i], this.ys[i + 1], f - i);
  }

  /** Axis point for meshes and camera (linear interpolation of samples). */
  sample(s: number): AxisSample {
    const f = clamp(s, 0.0, this.length - 1e-6) / DS;
    let i = Math.trunc(f);
    if (i >= this.xs.length - 1) i = this.xs.length - 2;
    const t = f - i;
    return {
      x: lerp(this.xs[i], this.xs[i + 1], t),
      y: lerp(this.ys[i], this.ys[i + 1], t),
      zLeft: lerp(this.zs[i], this.zs[i + 1], t),
      psi: lerp(this.psis[i], this.psis[i + 1], t),
    };
  }

  sOf(name: string, where: "s0" | "s1" = "s0"): number {
    for (const seg of this.segs) if (seg.name === name) return seg[where];
    throw new Error(`no segment ${name}`);
  }

  seg(name: string): Seg {
    for (const seg of this.segs) if (seg.name === name) return seg;
    throw new Error(`no segment ${name}`);
  }
}
