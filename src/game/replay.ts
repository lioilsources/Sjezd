// Run record (plan ch. 15.1): a header plus 3 bytes per step (cx, cy as int8 x127, button bits),
// run-length encoded over identical triples, then base64url. A run is a pure function of its input,
// so replaying the record through the same simulation gives the same time to the step.
import type { DisciplineId } from "../data/disciplines";
import { SIM_VERSION } from "../sim/const";
import type { InputFrame } from "../sim/types";
import type { Mode } from "./session";

export const REPLAY_VER = 1;

export interface ReplayHeader {
  ver: number;
  simVersion: number;
  discipline: DisciplineId;
  mode: Mode;
  trackId: string;
  /** Official time of the recorded run [ms]; the replay must reproduce it. */
  timeMs: number;
  steps: number;
}

export interface Replay {
  header: ReplayHeader;
  frames: InputFrame[];
}

const ACTION = 1, TAP_L = 2, TAP_R = 4;

/** Same rounding as the input layer (q8), as a signed byte. */
const toI8 = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 127);

export function quantize(f: InputFrame): InputFrame {
  return { cx: toI8(f.cx) / 127, cy: toI8(f.cy) / 127, buttons: { ...f.buttons } };
}

/** Collects the frames fed to the run, already quantised. */
export class Recorder {
  private bytes: number[] = [];
  steps = 0;

  push(f: InputFrame): void {
    const b = (f.buttons.action ? ACTION : 0) | (f.buttons.tapL ? TAP_L : 0) | (f.buttons.tapR ? TAP_R : 0);
    this.bytes.push(toI8(f.cx) & 0xff, toI8(f.cy) & 0xff, b);
    this.steps++;
  }

  clear(): void {
    this.bytes = [];
    this.steps = 0;
  }

  encode(h: Omit<ReplayHeader, "ver" | "simVersion" | "steps">): string {
    const header: ReplayHeader = { ver: REPLAY_VER, simVersion: SIM_VERSION, ...h, steps: this.steps };
    return `${b64url(new TextEncoder().encode(JSON.stringify(header)))}.${b64url(rle(this.bytes))}`;
  }
}

/** Run-length encoding: [count 1..255, cx, cy, bits] per run of identical triples. */
function rle(src: number[]): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < src.length; ) {
    let n = 1;
    while (n < 255 && i + 3 * n + 2 < src.length && src[i + 3 * n] === src[i] && src[i + 3 * n + 1] === src[i + 1] && src[i + 3 * n + 2] === src[i + 2]) n++;
    out.push(n, src[i], src[i + 1], src[i + 2]);
    i += 3 * n;
  }
  return Uint8Array.from(out);
}

function b64url(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function unb64url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}

const i8 = (b: number) => (b > 127 ? b - 256 : b);

/** Decodes a record; null when it is malformed or from another format version. */
export function decodeReplay(s: string): Replay | null {
  try {
    const [hs, bs] = s.split(".");
    const header = JSON.parse(new TextDecoder().decode(unb64url(hs))) as ReplayHeader;
    if (header.ver !== REPLAY_VER) return null;
    const b = unb64url(bs ?? "");
    if (b.length % 4 !== 0) return null;
    const frames: InputFrame[] = [];
    for (let i = 0; i < b.length; i += 4) {
      const f: InputFrame = {
        cx: i8(b[i + 1]) / 127, cy: i8(b[i + 2]) / 127,
        buttons: { action: (b[i + 3] & ACTION) !== 0, tapL: (b[i + 3] & TAP_L) !== 0, tapR: (b[i + 3] & TAP_R) !== 0 },
      };
      for (let k = 0; k < b[i]; k++) frames.push(f);
    }
    if (frames.length !== header.steps) return null;
    return { header, frames };
  } catch {
    return null;
  }
}
