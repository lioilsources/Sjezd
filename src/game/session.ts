// One run of the selected discipline plus the Coach ghost, driven by the run state machine (plan ch. 9.1):
// MENU -> READY -> COUNTDOWN -> START -> RUN -> OUTRUN (results), side ends CRASH and DNF.
import { SKI, SLEDS, type DisciplineId, type SkiParams, type SledId, type SledParams } from "../data/disciplines";
import { CERNA_STENA, SKI_GATES } from "../data/tracks/cernaStena";
import { KOTLINA } from "../data/tracks/kotlina";
import { DT } from "../sim/const";
import type { Official } from "../sim/race";
import type { TrackFrame } from "../sim/track/frame";
import { frameFor } from "../sim/track/load";
import { buildGates, skiLine, type Gate } from "../sim/track/piste";
import type { InputFrame } from "../sim/types";
import { isSled, skiRun, sledRun, type Pose, type Run } from "./run";

export type Phase = "MENU" | "READY" | "COUNTDOWN" | "START" | "RUN" | "OUTRUN" | "CRASH" | "DNF";
export type Mode = "manual" | "assisted";
export type SessionEvent = "beep" | "go" | "finish" | "crash" | "dnf";

/** Countdown: three beeps 0.6 s apart, then the start tone. */
export const COUNTDOWN_BEEPS = 3;
export const COUNTDOWN_GAP = 0.6;
/** Crash fade before the result card [s] (plan ch. 9.4). */
export const CRASH_FADE = 0.6;

export class Session {
  readonly gates: Gate[];
  private readonly line: (s: number) => number;
  /** Mutable copies for the debug panel. */
  readonly skiParams: SkiParams = { ...SKI };
  readonly sledParams: Record<SledId, SledParams> = { bob: { ...SLEDS.bob }, skeleton: { ...SLEDS.skeleton }, sane: { ...SLEDS.sane } };
  mode: Mode = "manual";
  phase: Phase = "MENU";
  /** Time spent in the current phase [s]. */
  phaseT = 0;
  /** Bot start for the player (headless tools). */
  botStart = false;
  run!: Run;
  ghost!: Run;
  prev!: Pose;
  cur!: Pose;
  ghostPrev!: Pose;
  ghostCur!: Pose;
  result: Official | null = null;
  readonly events: SessionEvent[] = [];
  private beeps = 0;

  constructor(public discipline: DisciplineId = "sjezd") {
    const piste = frameFor(CERNA_STENA);
    this.gates = buildGates(piste, SKI_GATES);
    this.line = skiLine(piste, this.gates);
    this.reset("MENU");
  }

  get frame(): TrackFrame {
    return frameFor(isSled(this.discipline) ? KOTLINA : CERNA_STENA);
  }

  private make(assisted: boolean, human: boolean): Run {
    const d = this.discipline;
    return isSled(d)
      ? sledRun(this.frame, this.sledParams[d], assisted, human)
      : skiRun(this.frame, this.skiParams, this.gates, this.line, assisted, human);
  }

  /** Back to the start line, READY by default (restart) or MENU. */
  reset(phase: "READY" | "MENU" = "READY"): void {
    this.run = this.make(this.mode === "assisted", !this.botStart);
    this.ghost = this.make(false, false);
    this.prev = this.cur = this.run.pose();
    this.ghostPrev = this.ghostCur = this.ghost.pose();
    this.result = null;
    this.events.length = 0;
    this.setPhase(phase);
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    this.phaseT = 0;
  }

  /** READY -> COUNTDOWN. */
  go(): void {
    if (this.phase !== "READY") return;
    this.setPhase("COUNTDOWN");
    this.beeps = 1;
    this.events.push("beep");
  }

  /** Skip the countdown (headless tools). */
  startNow(): void {
    if (this.phase === "READY" || this.phase === "COUNTDOWN") this.setPhase(this.run.started() ? "RUN" : "START");
  }

  get running(): boolean {
    return this.phase === "START" || this.phase === "RUN";
  }

  /** One fixed step. The ghost leaves with the player and keeps going after the player is done. */
  step(inp: InputFrame): void {
    if (this.phase === "MENU" || this.phase === "READY") return;
    this.phaseT += DT;
    this.prev = this.cur;
    this.ghostPrev = this.ghostCur;
    if (this.phase === "COUNTDOWN") {
      const n = Math.floor(this.phaseT / COUNTDOWN_GAP + 1e-9);
      if (n >= COUNTDOWN_BEEPS) {
        this.events.push("go");
        this.setPhase(this.run.started() ? "RUN" : "START");
      } else if (n >= this.beeps) {
        this.beeps += 1;
        this.events.push("beep");
      }
      return;
    }
    if ((this.run.moving() || this.phase !== "START") && !this.ghost.done()) {
      this.ghost.step(this.ghost.bot());
      this.ghostCur = this.ghost.pose();
    }
    if (this.phase === "OUTRUN") {
      this.run.outrun(DT, inp.buttons.action && this.discipline === "bob");
      this.cur = this.run.pose();
      return;
    }
    if (!this.running) return;
    this.run.step(inp);
    this.cur = this.run.pose();
    if (this.phase === "START" && this.run.started()) this.setPhase("RUN");
    if (this.run.done()) {
      this.result = this.run.official();
      const st = this.result.status;
      this.setPhase(st === "finish" ? "OUTRUN" : st === "crash" ? "CRASH" : "DNF");
      this.events.push(st);
    }
  }

  /** Countdown number to show (3, 2, 1), 0 when not counting. */
  get count(): number {
    return this.phase === "COUNTDOWN" ? COUNTDOWN_BEEPS - Math.floor(this.phaseT / COUNTDOWN_GAP + 1e-9) : 0;
  }
}
