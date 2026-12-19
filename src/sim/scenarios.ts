// Golden scenarios (plan ch. 16.1, refsim run_all). Inputs are unquantised floats.
import { CERNA_STENA, SKI_GATES } from "../data/tracks/cernaStena";
import { KOTLINA } from "../data/tracks/kotlina";
import { SKI, SLEDS, type SkiParams, type SledId, type SledParams } from "../data/disciplines";
import { botInput, skiBot, sledBot, type SkiBot } from "./bot";
import { clamp } from "./math";
import { ALL_ASSISTS, createSkiSim, NO_ASSISTS, skiResult, stepSki, type SkiAssists, type SkiSim } from "./ski";
import { createSledSim, sledResult, stepSled, type SledSim } from "./sled";
import { TrackFrame } from "./track/frame";
import { buildGates, skiLine } from "./track/piste";
import { input, type InputFrame, type RunResult } from "./types";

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

export interface SledScenario {
  name: string;
  discipline: SledId;
  damping: boolean;
  /** "bot": reference rider in aero posture, "noAero": upright, "none": no input. */
  rider: "bot" | "noAero" | "none";
}

export const SLED_SCENARIOS: SledScenario[] = (["bob", "skeleton", "sane"] as const).flatMap((d): SledScenario[] => [
  { name: d, discipline: d, damping: false, rider: "bot" },
  { name: `${d}_bez_aero`, discipline: d, damping: false, rider: "noAero" },
  { name: `${d}_bez_rizeni`, discipline: d, damping: false, rider: "none" },
  { name: `${d}_bez_rizeni_asist`, discipline: d, damping: true, rider: "none" },
]);

export function runSledScenario(sc: SledScenario, p: SledParams = SLEDS[sc.discipline]): { result: RunResult; sim: SledSim } {
  const frame = new TrackFrame(KOTLINA);
  const sim = createSledSim(frame, p, { damping: sc.damping });
  const bot = sledBot(frame, p, sc.rider === "bot");
  while (!sim.st.done) {
    const o = sc.rider === "none" ? { cx: 0, cy: 0 } : bot(sim.st);
    stepSled(sim, input(o.cx, o.cy));
  }
  return { result: sledResult(sim), sim };
}

/** Every golden scenario with a uniform runner. */
export const ALL_SCENARIOS: { name: string; run: () => { result: RunResult; print: string } }[] = [
  ...SKI_SCENARIOS.map((sc) => ({
    name: sc.name,
    run: () => {
      const { result, sim } = runSkiScenario(sc);
      return { result, print: fingerprint(sim) };
    },
  })),
  ...SLED_SCENARIOS.map((sc) => ({
    name: sc.name,
    run: () => {
      const { result, sim } = runSledScenario(sc);
      return { result, print: sledFingerprint(sim) };
    },
  })),
];

/** Deterministic fingerprint of the final state (FNV-1a over float64 bytes). */
export function fingerprint(sim: SkiSim): string {
  const st = sim.st;
  return fnv([st.s, st.u, st.v, st.psi, st.cx, st.post, st.t, st.steps, st.vmax, st.gmax, st.missed, st.jumps.length]);
}

export function sledFingerprint(sim: SledSim): string {
  const st = sim.st;
  return fnv([st.s, st.u, st.vs, st.vu, st.cx, st.t, st.steps, st.vmax, st.gmax, st.hits, st.lipHits]);
}

function fnv(nums: number[]): string {
  const bytes = new Uint8Array(new Float64Array(nums).buffer);
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}
