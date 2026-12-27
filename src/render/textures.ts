// Procedural textures drawn in code (plan ch. 19: stand-ins until Ol1n picks generated variants).
// Every texture is small, tiles in metres and is drawn once per scene.
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { Scene } from "@babylonjs/core/scene";
import { fbm, noise2, rng } from "./noise";

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

function canvasTex(scene: Scene, name: string, w: number, h: number, draw: Draw, wrap = true, alpha = false): DynamicTexture {
  const tex = new DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(tex.getContext() as CanvasRenderingContext2D, w, h);
  tex.update(true);
  tex.wrapU = tex.wrapV = wrap ? Texture.WRAP_ADDRESSMODE : Texture.CLAMP_ADDRESSMODE;
  tex.hasAlpha = alpha;
  tex.anisotropicFilteringLevel = 4;
  return tex;
}

/** Fill pixels from a function returning [r, g, b, a] 0..255. */
function pixels(c: CanvasRenderingContext2D, w: number, h: number, f: (x: number, y: number) => [number, number, number, number]): void {
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = f(x, y);
      const i = (y * w + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = a;
    }
  }
  c.putImageData(img, 0, 0);
}

/** Height field -> tangent-space normal map. */
function normalMap(c: CanvasRenderingContext2D, w: number, h: number, height: (x: number, y: number) => number, strength: number): void {
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height(x, y);
  const at = (x: number, y: number) => H[((y + h) % h) * w + ((x + w) % w)];
  pixels(c, w, h, (x, y) => {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
    const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    return [((-dx / l) * 0.5 + 0.5) * 255, ((-dy / l) * 0.5 + 0.5) * 255, ((1 / l) * 0.5 + 0.5) * 255, 255];
  });
}

/** Groomed corduroy: ridges every 4 cm across the track (tile = 1 m, U = across). */
export function corduroyNormal(scene: Scene): DynamicTexture {
  return canvasTex(scene, "corduroyN", 512, 512, (c, w, h) =>
    normalMap(c, w, h, (x, y) => {
      const ridge = Math.sin((x / w) * 25 * 2 * Math.PI);
      return ridge * 0.6 + fbm((x / w) * 8, (y / h) * 8, 3, 5) * 0.5;
    }, 1.6));
}

/** Snow colour with faint sparkle (tile = 2 m). */
export function snowSparkle(scene: Scene): DynamicTexture {
  const r = rng(11);
  const specks = new Set<number>();
  for (let i = 0; i < 900; i++) specks.add(Math.floor(r() * 512 * 512));
  return canvasTex(scene, "snowD", 512, 512, (c, w, h) =>
    pixels(c, w, h, (x, y) => {
      if (specks.has(y * w + x)) return [255, 255, 255, 255];
      const n = fbm((x / w) * 6, (y / h) * 6, 4, 2) * 0.5 + 0.5;
      const v = 232 + n * 20;
      return [v - 6, v - 2, Math.min(255, v + 6), 255];
    }));
}

/** Ice: fine grooves along the run (tile = 1 m, V = along). */
export function iceNormal(scene: Scene): DynamicTexture {
  const r = rng(23);
  const grooves = Array.from({ length: 70 }, () => [r() * 512, 0.4 + r() * 1.6, 0.3 + r() * 0.7]);
  return canvasTex(scene, "iceN", 512, 512, (c, w, h) =>
    normalMap(c, w, h, (x, y) => {
      let g = 0;
      for (const [gx, gw, gd] of grooves) {
        const d = Math.abs(((x - gx + w * 1.5) % w) - w / 2);
        if (d < gw * 2) g -= gd * Math.exp(-(d * d) / (gw * gw));
      }
      return g + noise2((x / w) * 40, (y / h) * 3, 9) * 0.3;
    }, 0.9));
}

/** Ice colour: blue-white with soft cloudy patches (tile = 4 m). */
export function iceColor(scene: Scene): DynamicTexture {
  return canvasTex(scene, "iceD", 256, 256, (c, w, h) =>
    pixels(c, w, h, (x, y) => {
      const n = fbm((x / w) * 4, (y / h) * 4, 4, 31) * 0.5 + 0.5;
      return [205 + n * 35, 225 + n * 25, 245 + n * 10, 255];
    }));
}

/** Concrete (tile = 2 m). */
export function concrete(scene: Scene): DynamicTexture {
  return canvasTex(scene, "concrete", 256, 256, (c, w, h) =>
    pixels(c, w, h, (x, y) => {
      const n = fbm((x / w) * 10, (y / h) * 10, 4, 41) * 0.5 + 0.5;
      const v = 150 + n * 50;
      return [v, v, v + 3, 255];
    }));
}

/** Orange safety net with diamond mesh and transparency (tile = 1 m). */
export function netTexture(scene: Scene): DynamicTexture {
  return canvasTex(scene, "net", 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = "rgba(255,110,15,0.95)";
    c.lineWidth = 3;
    for (let k = -w; k < 2 * w; k += w / 4) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + h, h);
      c.moveTo(k, h);
      c.lineTo(k + h, 0);
      c.stroke();
    }
    c.fillStyle = "rgba(255,110,15,1)";
    c.fillRect(0, 0, w, 6);
  }, true, true);
}

/**
 * Mountain panorama (360 degrees around the scene): far blue ridges, a nearer snowy range.
 * Transparent above the skyline so the sky dome shows through.
 */
export function mountains(scene: Scene): DynamicTexture {
  return canvasTex(scene, "mountains", 2048, 1024, (c, w, h) => {
    // ranges in the top half; below them the near range runs on into a hazy valley that meets the fog
    const top = 0.5;
    const layers = [
      { base: 0.6, amp: 0.42, f: 3, seed: 3, rock: [128, 148, 178], snow: [238, 243, 250], haze: 0.35 },
      { base: 0.72, amp: 0.32, f: 5, seed: 7, rock: [92, 112, 140], snow: [242, 246, 252], haze: 0.18 },
      { base: 0.88, amp: 0.18, f: 9, seed: 13, rock: [60, 78, 92], snow: [214, 224, 234], haze: 0.05 },
    ];
    const hz = [200, 216, 236];
    const img = c.createImageData(w, h);
    for (const L of layers) {
      const snowY = h * top * (L.base - L.amp * 0.45);
      for (let x = 0; x < w; x++) {
        // wrap the noise around the cylinder so the seam does not show
        const a = (x / w) * 2 * Math.PI;
        const n = fbm(Math.cos(a) * L.f + 10, Math.sin(a) * L.f + 10, 5, L.seed);
        const y0 = h * top * (L.base - L.amp * Math.abs(n) ** 0.8);
        // snow on the peaks, ragged edge; rock below fading into haze towards the foot
        const edge = snowY + fbm(x / 9, L.seed, 2, 3) * h * top * 0.06;
        for (let y = Math.floor(y0); y < h; y++) {
          const t = Math.min(1, (y - y0) / Math.max(1, h * top - y0));
          const base = y < edge ? L.snow : L.rock;
          const k = Math.min(1, L.haze + t * 0.35);
          const o = (y * w + x) * 4;
          for (let i = 0; i < 3; i++) img.data[o + i] = base[i] + (hz[i] - base[i]) * k;
          img.data[o + 3] = 255;
        }
      }
    }
    c.putImageData(img, 0, 0);
  }, true, true);
}

/** Banner with text on a colour (tile = the whole banner). */
export function banner(scene: Scene, name: string, text: string, bg: string, fg: string): DynamicTexture {
  return canvasTex(scene, name, 512, 128, (c, w, h) => {
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    c.fillStyle = fg;
    c.font = "bold 76px system-ui, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h / 2 + 4);
  }, false);
}
