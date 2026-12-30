// Generated textures (plan ch. 19) through ComfyUI on SPARK: Qwen-Image renders a picture, the tool
// rolls it by half a tile and repaints the seam cross, then derives the game map (normal from height,
// alpha by chroma key, downscale). Variants land in run/textures/<name>/ with a 2 x 2 seam check.
// Run through the broker: sparkctl exec sjezd comfyui 90 10 "sjezd textures" -- npm run textures -- [names] [--variants N]
// Existing outputs are skipped, so an interrupted batch continues where it stopped.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { repaint, txt2img } from "./lib/comfy";
import { blend, decodePng, encodePng, keyGreen, normalFromHeight, quilt, resize, tile2x2, withHole, type Img } from "./lib/img";

interface Spec {
  name: string;
  prompt: string;
  /** Render size (multiples of 16). */
  w: number;
  h: number;
  /** Size of the game map. */
  out: [number, number];
  /** Seamless in both directions, or only around (the panorama). */
  tile: "both" | "x";
  kind: "color" | "normal" | "keyed";
  /** Repaint along the cuts: soft width [px] and denoise (wide and strong where the content cannot match). */
  seam?: [number, number];
  /** Normal map strength (Sobel on luminance). */
  strength?: number;
}

const TOP = "Flat material texture swatch, seamless tileable, camera looking straight down at a flat surface, orthographic, uniform flat diffuse lighting, no shadows, no objects, no scene, no horizon, fills the whole frame edge to edge, photorealistic, high detail.";

export const SPECS: Spec[] = [
  {
    name: "snow_corduroy_normal", w: 1024, h: 1024, out: [1024, 1024], tile: "both", kind: "normal", strength: 2.5,
    prompt: `Close-up of groomed snow corduroy: fine straight parallel ridges running vertically from top to bottom, evenly spaced, white snow. ${TOP}`,
  },
  {
    name: "snow_sparkle", w: 1024, h: 1024, out: [512, 512], tile: "both", kind: "color",
    prompt: `Fresh compact white snow surface close-up with tiny glittering ice crystals catching the sun, cold bluish white. ${TOP}`,
  },
  {
    name: "ice_normal", w: 1024, h: 1024, out: [1024, 1024], tile: "both", kind: "normal", strength: 2.0,
    prompt: `Close-up of smooth hard ice with many fine thin straight scratches all running vertically from top to bottom, pale blue white ice. ${TOP}`,
  },
  {
    name: "concrete", w: 1024, h: 1024, out: [1024, 1024], tile: "both", kind: "color",
    prompt: `Close-up of weathered grey poured concrete, fine pores and small air holes, faint stains, uniform surface. ${TOP}`,
  },
  {
    name: "roof_panel", w: 1024, h: 1024, out: [512, 512], tile: "both", kind: "color",
    prompt: `Close-up of translucent milky white twin-wall polycarbonate sheet, straight vertical ribs from top to bottom, soft light shining through, clean. ${TOP}`,
  },
  {
    name: "net_orange", w: 1024, h: 1024, out: [512, 512], tile: "both", kind: "keyed",
    prompt: `Bright orange plastic safety fence net with a regular diamond mesh, thin strands, front view, filling the whole frame, on a solid pure bright green background (#00FF00), seamless tileable pattern, flat even lighting, no shadows.`,
  },
  {
    name: "mountains_panorama", w: 2048, h: 512, out: [4096, 1024], tile: "x", kind: "keyed", seam: [90, 0.7],
    prompt: `Wide panorama of a snowy Alpine mountain range, jagged rocky peaks covered in snow, blue hazy distant ridges behind a nearer range, the lower part fading into soft valley haze, sky is solid pure bright green (#00FF00), seamless horizontally, photorealistic.`,
  },
];

/** Quilted tile (minimum-error cuts), then a light repaint along the cut lines. */
async function seamless(img: Img, s: Spec, seed: number, prefix: string): Promise<Img> {
  const [soft, denoise] = s.seam ?? [10, 0.3];
  const q = quilt(img, s.tile === "both", Math.round(img.h / 8), Math.round(img.h / 16), soft);
  const fixed = decodePng(await repaint(withHole(q.img, q.seams), s.prompt, seed + 1000, denoise, prefix));
  return blend(q.img, fixed, q.seams);
}

function toGame(img: Img, s: Spec): Img {
  let o = img;
  if (s.kind === "normal") o = normalFromHeight(o, s.strength ?? 2);
  if (s.kind === "keyed") o = keyGreen(o);
  if (o.w !== s.out[0] || o.h !== s.out[1]) o = resize(o, s.out[0], s.out[1]);
  return o;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const vi = args.indexOf("--variants");
  const variants = vi >= 0 ? Number(args[vi + 1]) : 4;
  const names = args.filter((a, i) => !a.startsWith("--") && (vi < 0 || i !== vi + 1));
  const specs = names.length ? SPECS.filter((s) => names.includes(s.name)) : SPECS;
  let ok = 0, failed = 0;
  for (const s of specs) {
    const dir = `run/textures/${s.name}`;
    mkdirSync(dir, { recursive: true });
    for (let v = 1; v <= variants; v++) {
      const out = `${dir}/${s.name}-v${v}.png`;
      if (existsSync(out)) continue;
      const seed = 7100 + v * 37 + s.name.length;
      const prefix = `sjezd/${s.name}-v${v}`;
      try {
        const t0 = Date.now();
        const raw = decodePng(await txt2img(s.prompt, seed, s.w, s.h, prefix));
        writeFileSync(`${dir}/${s.name}-v${v}-raw.png`, encodePng(raw));
        const tiled = await seamless(raw, s, seed, prefix);
        writeFileSync(`${dir}/${s.name}-v${v}-albedo.png`, encodePng(tiled));
        const game = toGame(tiled, s);
        writeFileSync(`${dir}/${s.name}-v${v}-check.png`, encodePng(tile2x2(s.tile === "both" ? resize(game, 512, 512 * game.h / game.w) : resize(game, 1024, 256))));
        writeFileSync(out, encodePng(game));
        ok++;
        console.log(`${out} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      } catch (e) {
        failed++;
        console.error(`${out}: ${(e as Error).message}`);
      }
    }
  }
  console.log(JSON.stringify({ images: { ok, failed } }));
  if (failed) process.exitCode = 1;
}

await main();
