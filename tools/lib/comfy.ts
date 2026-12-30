// Minimal ComfyUI client for the texture tool: Qwen-Image text-to-image and masked repaint.
// COMFY_URL comes from the environment (see .env.example). Qwen-Image is Apache 2.0, so its output may ship.
import type { Img } from "./img";
import { encodePng } from "./img";

export const comfyBase = (): string => process.env.COMFY_URL ?? "http://localhost:8188";

const NEGATIVE = "text, letters, watermark, signature, logo, frame, border, vignette, people, blurry, perspective, horizon";

async function call(path: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${comfyBase()}${path}`, body === undefined ? {} : {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()) as Record<string, unknown>;
}

/** Qwen-Image fp8: 20 steps, cfg 2.5, AuraFlow shift 3.1. */
function base(prompt: string, seed: number) {
  return {
    "1": { class_type: "UNETLoader", inputs: { unet_name: "qwen_image_fp8_e4m3fn.safetensors", weight_dtype: "default" } },
    "2": { class_type: "CLIPLoader", inputs: { clip_name: "qwen_2.5_vl_7b_fp8_scaled.safetensors", type: "qwen_image" } },
    "3": { class_type: "VAELoader", inputs: { vae_name: "qwen_image_vae.safetensors" } },
    "4": { class_type: "CLIPTextEncode", inputs: { text: prompt, clip: ["2", 0] } },
    "5": { class_type: "CLIPTextEncode", inputs: { text: NEGATIVE, clip: ["2", 0] } },
    "10": { class_type: "ModelSamplingAuraFlow", inputs: { model: ["1", 0], shift: 3.1 } },
    sampler: (latent: [string, number], denoise: number) => ({
      class_type: "KSampler",
      inputs: {
        model: ["10", 0], positive: ["4", 0], negative: ["5", 0], latent_image: latent,
        seed, steps: 20, cfg: 2.5, sampler_name: "euler", scheduler: "simple", denoise,
      },
    }),
  };
}

function graph(prompt: string, seed: number, latent: Record<string, unknown>, latentRef: [string, number], denoise: number, prefix: string) {
  const b = base(prompt, seed);
  const { sampler, ...nodes } = b;
  return {
    ...nodes,
    ...latent,
    "7": sampler(latentRef, denoise),
    "8": { class_type: "VAEDecode", inputs: { samples: ["7", 0], vae: ["3", 0] } },
    "9": { class_type: "SaveImage", inputs: { images: ["8", 0], filename_prefix: prefix } },
  };
}

async function run(workflow: Record<string, unknown>): Promise<Buffer> {
  const res = await call("/prompt", { prompt: workflow, client_id: "sjezd-textures" });
  const errs = res.node_errors as Record<string, unknown> | undefined;
  if (errs && Object.keys(errs).length) throw new Error(`node_errors: ${JSON.stringify(errs)}`);
  const id = res.prompt_id as string;
  const deadline = Date.now() + 15 * 60_000;
  while (Date.now() < deadline) {
    const hist = await call(`/history/${id}`);
    const entry = hist[id] as { status?: { status_str?: string }; outputs?: Record<string, { images?: { filename: string; subfolder: string; type: string }[] }> } | undefined;
    if (entry) {
      if (entry.status?.status_str === "error") throw new Error(`render failed: ${JSON.stringify(entry.status)}`);
      const img = entry.outputs?.["9"]?.images?.[0];
      if (!img) throw new Error("render produced no image");
      const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder, type: img.type });
      const r = await fetch(`${comfyBase()}/view?${q}`);
      return Buffer.from(await r.arrayBuffer());
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("render timeout");
}

export function txt2img(prompt: string, seed: number, w: number, h: number, prefix: string): Promise<Buffer> {
  return run(graph(prompt, seed, { "6": { class_type: "EmptySD3LatentImage", inputs: { width: w, height: h, batch_size: 1 } } }, ["6", 0], 1.0, prefix));
}

async function upload(img: Img, name: string): Promise<string> {
  const form = new FormData();
  form.append("image", new Blob([new Uint8Array(encodePng(img))], { type: "image/png" }), name);
  form.append("overwrite", "true");
  const res = await fetch(`${comfyBase()}/upload/image`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`upload: HTTP ${res.status}`);
  return ((await res.json()) as { name: string }).name;
}

/** Repaints where the image is transparent (ComfyUI LoadImage: mask = 1 - alpha). */
export async function repaint(img: Img, prompt: string, seed: number, denoise: number, prefix: string): Promise<Buffer> {
  const name = await upload(img, `${prefix.replace(/\W+/g, "_")}_seam.png`);
  return run(graph(prompt, seed, {
    "11": { class_type: "LoadImage", inputs: { image: name } },
    "12": { class_type: "VAEEncode", inputs: { pixels: ["11", 0], vae: ["3", 0] } },
    "13": { class_type: "SetLatentNoiseMask", inputs: { samples: ["12", 0], mask: ["11", 1] } },
  }, ["13", 0], denoise, prefix));
}
