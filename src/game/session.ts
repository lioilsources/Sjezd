// One run of the selected discipline plus the Coach ghost (bot start, no start sequence yet).
import { SKI, SLEDS, type DisciplineId, type SkiParams, type SledId, type SledParams } from "../data/disciplines";
import { CERNA_STENA, SKI_GATES } from "../data/tracks/cernaStena";
import { KOTLINA } from "../data/tracks/kotlina";
import type { TrackFrame } from "../sim/track/frame";
import { frameFor } from "../sim/track/load";
import { buildGates, skiLine, type Gate } from "../sim/track/piste";
import type { InputFrame } from "../sim/types";
import { isSled, skiRun, sledRun, type Pose, type Run } from "./run";

export type Phase = "READY" | "RUN" | "FINISH" | "CRASH";
export type Mode = "manual" | "assisted";

export class Session {
  readonly gates: Gate[];
  private readonly line: (s: number) => number;
  /** Mutable copies for the debug panel. */
  readonly skiParams: SkiParams = { ...SKI };
  readonly sledParams: Record<SledId, SledParams> = { bob: { ...SLEDS.bob }, skeleton: { ...SLEDS.skeleton }, sane: { ...SLEDS.sane } };
  mode: Mode = "manual";
  phase: Phase = "READY";
  run!: Run;
  ghost!: Run;
  prev!: Pose;
  cur!: Pose;
  ghostPrev!: Pose;
  ghostCur!: Pose;

  constructor(public discipline: DisciplineId = "sjezd") {
    const piste = frameFor(CERNA_STENA);
    this.gates = buildGates(piste, SKI_GATES);
    this.line = skiLine(piste, this.gates);
    this.reset();
  }

  get frame(): TrackFrame {
    return frameFor(isSled(this.discipline) ? KOTLINA : CERNA_STENA);
  }

  private make(assisted: boolean): Run {
    const d = this.discipline;
    return isSled(d) ? sledRun(this.frame, this.sledParams[d], assisted) : skiRun(this.frame, this.skiParams, this.gates, this.line, assisted);
  }

  reset(): void {
    this.run = this.make(this.mode === "assisted");
    this.ghost = this.make(false);
    this.prev = this.cur = this.run.pose();
    this.ghostPrev = this.ghostCur = this.ghost.pose();
    this.phase = "READY";
  }

  start(): void {
    if (this.phase === "READY") this.phase = "RUN";
  }

  /** One fixed step. The ghost keeps going after the player is done. */
  step(inp: InputFrame): void {
    if (this.phase === "READY") return;
    this.prev = this.cur;
    this.ghostPrev = this.ghostCur;
    if (!this.ghost.done()) {
      this.ghost.step(this.ghost.bot());
      this.ghostCur = this.ghost.pose();
    }
    if (this.phase !== "RUN") return;
    this.run.step(inp);
    this.cur = this.run.pose();
    if (this.run.done()) this.phase = this.run.result().finished ? "FINISH" : "CRASH";
  }
}
