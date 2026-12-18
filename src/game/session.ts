// One run of the skier plus the Coach ghost (M0: bot start, no start sequence yet).
import { CERNA_STENA, SKI_GATES } from "../data/tracks/cernaStena";
import { SKI, type SkiParams } from "../data/disciplines";
import { botInput, skiBot, type SkiBot } from "../sim/bot";
import { DT, G } from "../sim/const";
import { clamp, lerp } from "../sim/math";
import { ALL_ASSISTS, createSkiSim, NO_ASSISTS, skiY, stepSki, type SkiSim } from "../sim/ski";
import type { TrackFrame } from "../sim/track/frame";
import { frameFor } from "../sim/track/load";
import { buildGates, skiLine, type Gate } from "../sim/track/piste";
import type { InputFrame } from "../sim/types";

export type Phase = "READY" | "RUN" | "FINISH" | "CRASH";
export type Mode = "manual" | "assisted";

/** Interpolatable pose for rendering. */
export interface Pose {
  s: number;
  u: number;
  y: number;
  psi: number;
  v: number;
  post: number;
  lean: number;
  cx: number;
  air: boolean;
  vh: number;
  vy: number;
}

export function poseOf(sim: SkiSim): Pose {
  const st = sim.st;
  return {
    s: st.s, u: st.u, y: skiY(sim), psi: st.psi, v: st.air ? Math.hypot(st.vh, st.vy) : st.v,
    post: st.post, lean: Math.atan2(st.aLat, G), cx: st.cx, air: st.air, vh: st.vh, vy: st.vy,
  };
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    s: lerp(a.s, b.s, t), u: lerp(a.u, b.u, t), y: lerp(a.y, b.y, t), psi: lerp(a.psi, b.psi, t),
    v: lerp(a.v, b.v, t), post: lerp(a.post, b.post, t), lean: lerp(a.lean, b.lean, t),
    cx: lerp(a.cx, b.cx, t), air: b.air, vh: lerp(a.vh, b.vh, t), vy: lerp(a.vy, b.vy, t),
  };
}

export class Session {
  readonly frame: TrackFrame;
  readonly gates: Gate[];
  readonly line: (s: number) => number;
  readonly params: SkiParams;
  mode: Mode = "manual";
  phase: Phase = "READY";
  sim!: SkiSim;
  ghost!: SkiSim;
  private ghostBot!: SkiBot;
  private guide!: SkiBot;
  prev!: Pose;
  cur!: Pose;
  ghostPrev!: Pose;
  ghostCur!: Pose;

  constructor() {
    this.frame = frameFor(CERNA_STENA);
    this.gates = buildGates(this.frame, SKI_GATES);
    this.line = skiLine(this.frame, this.gates);
    this.params = { ...SKI };
    this.reset();
  }

  reset(): void {
    const assists = this.mode === "assisted" ? ALL_ASSISTS : NO_ASSISTS;
    this.sim = createSkiSim(this.frame, this.params, this.gates, assists);
    this.ghost = createSkiSim(this.frame, this.params, this.gates, NO_ASSISTS);
    this.ghostBot = skiBot(this.frame, this.params, this.line);
    this.guide = skiBot(this.frame, this.params, this.line);
    this.prev = this.cur = poseOf(this.sim);
    this.ghostPrev = this.ghostCur = poseOf(this.ghost);
    this.phase = "READY";
  }

  start(): void {
    if (this.phase === "READY") this.phase = "RUN";
  }

  /** One fixed step. */
  step(inp: InputFrame): void {
    if (this.phase !== "RUN" && this.phase !== "FINISH" && this.phase !== "CRASH") return;
    this.prev = this.cur;
    this.ghostPrev = this.ghostCur;
    if (!this.ghost.st.done) {
      stepSki(this.ghost, botInput(this.ghostBot(this.ghost.st)));
      this.ghostCur = poseOf(this.ghost);
    }
    if (this.phase !== "RUN") return;
    let i = inp;
    if (this.mode === "assisted") {
      i = { ...inp, cx: clamp(inp.cx + 0.6 * this.guide(this.sim.st).cx, -1.0, 1.0) };
    }
    stepSki(this.sim, i);
    this.cur = poseOf(this.sim);
    if (this.sim.st.done) this.phase = this.sim.st.crash ? "CRASH" : this.sim.st.finished ? "FINISH" : "CRASH";
  }

  get dt(): number {
    return DT;
  }
}
