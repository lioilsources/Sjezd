// Golden scenarios (plan ch. 16.1, refsim run_all). Inputs are unquantised floats.
import { CERNA_STENA, SKI_GATES } from "../data/tracks/cernaStena";
import { SKI, type SkiParams } from "../data/disciplines";
import { botInput, skiBot, type SkiBot } from "./bot";
import { clamp } from "./math";
import { ALL_ASSISTS, createSkiSim, NO_ASSISTS, skiResult, stepSki, type SkiAssists, type SkiSim } from "./ski";
import { TrackFrame } from "./track/frame";
import { buildGates, skiLine } from "./track/piste";
import type { InputFrame, RunResult } from "./types";

type Ctrl = (sim: SkiSim) => InputFrame;

export interface SkiScenario {
  name: string;
  assists: SkiAssists;
  ctrl: (frame: TrackFrame, p: SkiParams, line: (s: number) => number) => Ctrl;
}

const view = (sim: SkiSim) => sim.st;

function fromBot(make: () => SkiBot, force: Partial<{ cx: number; cy: number; prejump: boolean }> = {}) {
  return () => {
    const bot = make();
    return (sim: SkiSim) => botInput({ ...bot(view(sim)), ...force });
  };
}

const ASSIST_REF: SkiAssists = { clampSkid: true, autoPrejump: true, softLanding: true, netBounce: false };

export const SKI_SCENARIOS: SkiScenario[] = [
  { name: "sjezd", assists: NO_ASSISTS, ctrl: (f, p, l) => fromBot(() => skiBot(f, p, l))() },
  { name: "sjezd_bez_predskoku", assists: NO_ASSISTS, ctrl: (f, p, l) => fromBot(() => skiBot(f, p, l), { prejump: false })() },
  { name: "sjezd_bez_vajicka", assists: NO_ASSISTS, ctrl: (f, p, l) => fromBot(() => skiBot(f, p, l), { cy: 0.0 })() },
  { name: "sjezd_asistovany", assists: ASSIST_REF, ctrl: (f, p, l) => fromBot(() => skiBot(f, p, l), { prejump: false })() },
  { name: "sjezd_bez_rizeni", assists: NO_ASSISTS, ctrl: () => () => ({ cx: 0, cy: 1, buttons: { action: false, tapL: false, tapR: false } }) },
  {
    name: "sjezd_bez_rizeni_asist",
    assists: ASSIST_REF,
    ctrl: (f, p, l) => {
      const guide = skiBot(f, p, l);
      return (sim) => ({ cx: clamp(0.0 + 0.6 * guide(view(sim)).cx, -1.0, 1.0), cy: 0, buttons: { action: false, tapL: false, tapR: false } });
    },
  },
];

export { ALL_ASSISTS };

export function runSkiScenario(sc: SkiScenario, p: SkiParams = SKI): { result: RunResult; sim: SkiSim } {
  const frame = new TrackFrame(CERNA_STENA);
  const gates = buildGates(frame, SKI_GATES);
  const line = skiLine(frame, gates);
  const sim = createSkiSim(frame, p, gates, sc.assists);
  const ctrl = sc.ctrl(frame, p, line);
  while (!sim.st.done) stepSki(sim, ctrl(sim));
  return { result: skiResult(sim), sim };
}

/** Deterministic fingerprint of the final state (FNV-1a over float64 bytes). */
export function fingerprint(sim: SkiSim): string {
  const st = sim.st;
  const nums = [st.s, st.u, st.v, st.psi, st.cx, st.post, st.t, st.steps, st.vmax, st.gmax, st.missed, st.jumps.length];
  const buf = new Float64Array(nums);
  const bytes = new Uint8Array(buf.buffer);
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
