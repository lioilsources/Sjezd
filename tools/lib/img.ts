// Small RGBA image helpers for the texture tool (pngjs, no native code).
import { PNG } from "pngjs";

export interface Img {
  w: number;
  h: number;
  /** RGBA, 0..255. */
  d: Uint8ClampedArray;
}

export const blank = (w: number, h: number): Img => ({ w, h, d: new Uint8ClampedArray(w * h * 4) });

export function decodePng(buf: Buffer): Img {
  const p = PNG.sync.read(buf);
  return { w: p.width, h: p.height, d: new Uint8ClampedArray(p.data) };
}

export function encodePng(img: Img): Buffer {
  const p = new PNG({ width: img.w, height: img.h });
  p.data = Buffer.from(img.d.buffer, img.d.byteOffset, img.d.byteLength);
  return PNG.sync.write(p);
}

/** Shift with wrap-around (half a tile moves the edges into the middle). */
export function roll(img: Img, dx: number, dy: number): Img {
  const o = blank(img.w, img.h);
  for (let y = 0; y < img.h; y++) {
    const sy = (((y - dy) % img.h) + img.h) % img.h;
    for (let x = 0; x < img.w; x++) {
      const sx = (((x - dx) % img.w) + img.w) % img.w;
      o.d.set(img.d.subarray((sy * img.w + sx) * 4, (sy * img.w + sx) * 4 + 4), (y * img.w + x) * 4);
    }
  }
  return o;
}

/** Squared colour difference of two images at pixel i. */
const diff = (a: Img, b: Img, i: number) => {
  let e = 0;
  for (let c = 0; c < 3; c++) e += (a.d[i * 4 + c] - b.d[i * 4 + c]) ** 2;
  return e;
};

/**
 * Minimum-error cut (image quilting): a path through columns [x0, x1) from top to bottom, one column per row,
 * moving at most one column per row, where a and b differ least. Returns the column for every row.
 */
function vCut(a: Img, b: Img, x0: number, x1: number): Int32Array {
  const n = x1 - x0, h = a.h;
  const cost = new Float64Array(n * h);
  for (let y = 0; y < h; y++) {
    for (let k = 0; k < n; k++) {
      const e = diff(a, b, y * a.w + x0 + k);
      let best = 0;
      if (y > 0) {
        best = cost[(y - 1) * n + k];
        if (k > 0) best = Math.min(best, cost[(y - 1) * n + k - 1]);
        if (k < n - 1) best = Math.min(best, cost[(y - 1) * n + k + 1]);
      }
      cost[y * n + k] = e + best;
    }
  }
  const path = new Int32Array(h);
  let k = 0;
  for (let j = 1; j < n; j++) if (cost[(h - 1) * n + j] < cost[(h - 1) * n + k]) k = j;
  for (let y = h - 1; y >= 0; y--) {
    path[y] = x0 + k;
    if (y > 0) {
      let kk = k;
      for (const j of [k - 1, k + 1]) if (j >= 0 && j < n && cost[(y - 1) * n + j] < cost[(y - 1) * n + kk]) kk = j;
      k = kk;
    }
  }
  return path;
}

/** Transposed image (rows become columns), so horizontal cuts reuse vCut. */
function transpose(img: Img): Img {
  const o = blank(img.h, img.w);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) o.d.set(img.d.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4), (x * o.w + y) * 4);
  return o;
}

/**
 * Makes a picture tile. Rolled by half, its edges meet the old middle, but the old edges now form a seam cross
 * in the middle. The arms of the cross take pixels from copies that are continuous there (rolled only one way,
 * the centre from the original), switching along minimum-error cuts. Returns the image and a soft mask of the
 * cut lines for a light repaint.
 */
export function quilt(img: Img, both: boolean, arm: number, slack: number, soft = 10): { img: Img; seams: Float32Array } {
  const { w, h } = img;
  const A = roll(img, w / 2, both ? h / 2 : 0);
  const V = both ? roll(img, 0, h / 2) : img;
  const left = vCut(A, V, w / 2 - arm - slack, w / 2 - arm + slack);
  const right = vCut(A, V, w / 2 + arm - slack, w / 2 + arm + slack);
  let top: Int32Array | null = null, bottom: Int32Array | null = null, H: Img | null = null;
  if (both) {
    H = roll(img, w / 2, 0);
    const At = transpose(A), Ht = transpose(H);
    top = vCut(At, Ht, h / 2 - arm - slack, h / 2 - arm + slack);
    bottom = vCut(At, Ht, h / 2 + arm - slack, h / 2 + arm + slack);
  }
  const o = blank(w, h);
  const seams = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inV = x >= left[y] && x < right[y];
      const inH = top !== null && bottom !== null && y >= top[x] && y < bottom[x];
      const src = inV && inH ? img : inV ? V : inH ? H! : A;
      const i = y * w + x;
      o.d.set(src.d.subarray(i * 4, i * 4 + 4), i * 4);
      let d = Math.min(Math.abs(x - left[y]), Math.abs(x - right[y]));
      if (top && bottom) d = Math.min(d, Math.abs(y - top[x]), Math.abs(y - bottom[x]));
      seams[i] = Math.max(0, Math.min(1, 1.5 - (1.5 * d) / soft));
    }
  }
  return { img: o, seams };
}

/** The image with alpha 0 where the mask asks for repaint (ComfyUI LoadImage: mask = 1 - alpha). */
export function withHole(img: Img, mask: Float32Array): Img {
  const o = { w: img.w, h: img.h, d: new Uint8ClampedArray(img.d) };
  for (let i = 0; i < mask.length; i++) o.d[i * 4 + 3] = mask[i] > 0.02 ? 0 : 255;
  return o;
}

/** a outside the mask, b inside, soft in between. */
export function blend(a: Img, b: Img, mask: Float32Array): Img {
  const o = blank(a.w, a.h);
  for (let i = 0; i < mask.length; i++) {
    const t = mask[i];
    for (let c = 0; c < 4; c++) o.d[i * 4 + c] = a.d[i * 4 + c] * (1 - t) + b.d[i * 4 + c] * t;
  }
  return o;
}

/** Area-average resize (fine for downscaling, bilinear-ish for upscaling). */
export function resize(img: Img, w: number, h: number): Img {
  const o = blank(w, h);
  const sx = img.w / w, sy = img.h / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const x0 = x * sx, y0 = y * sy;
      const acc = [0, 0, 0, 0];
      let n = 0;
      for (let yy = Math.floor(y0); yy < Math.max(Math.floor(y0) + 1, Math.ceil(y0 + sy)); yy++) {
        for (let xx = Math.floor(x0); xx < Math.max(Math.floor(x0) + 1, Math.ceil(x0 + sx)); xx++) {
          const i = (Math.min(img.h - 1, yy) * img.w + Math.min(img.w - 1, xx)) * 4;
          for (let c = 0; c < 4; c++) acc[c] += img.d[i + c];
          n++;
        }
      }
      for (let c = 0; c < 4; c++) o.d[(y * w + x) * 4 + c] = acc[c] / n;
    }
  }
  return o;
}

const lum = (img: Img, i: number) => (0.299 * img.d[i * 4] + 0.587 * img.d[i * 4 + 1] + 0.114 * img.d[i * 4 + 2]) / 255;

/** Luminance as height -> tangent-space normal map (Sobel, wrapping), same convention as the in-game maps. */
export function normalFromHeight(img: Img, strength: number): Img {
  const { w, h } = img;
  const H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = lum(img, i);
  const at = (x: number, y: number) => H[(((y % h) + h) % h) * w + (((x % w) + w) % w)];
  const o = blank(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1)) * strength;
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      o.d[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      o.d[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      o.d[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      o.d[i + 3] = 255;
    }
  }
  return o;
}

/** Chroma key on pure green: alpha from how much green dominates; despill the edges. */
export function keyGreen(img: Img): Img {
  const o = { w: img.w, h: img.h, d: new Uint8ClampedArray(img.d) };
  for (let i = 0; i < img.w * img.h; i++) {
    const r = img.d[i * 4], g = img.d[i * 4 + 1], b = img.d[i * 4 + 2];
    const dom = g - Math.max(r, b);
    const a = Math.max(0, Math.min(1, 1 - (dom - 12) / 36));
    o.d[i * 4 + 3] = a * 255;
    o.d[i * 4 + 1] = Math.min(g, (r + b) / 2 + 15);
  }
  return o;
}

/** 2 x 2 copies side by side, for checking that the tile has no seams. */
export function tile2x2(img: Img): Img {
  const o = blank(img.w * 2, img.h * 2);
  for (let ty = 0; ty < 2; ty++) {
    for (let y = 0; y < img.h; y++) {
      for (let tx = 0; tx < 2; tx++) {
        o.d.set(img.d.subarray(y * img.w * 4, (y + 1) * img.w * 4), ((ty * img.h + y) * o.w + tx * img.w) * 4);
      }
    }
  }
  return o;
}
