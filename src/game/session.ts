// One run of the selected discipline plus the Coach ghost, driven by the run state machine (plan ch. 9.1):
// MENU -> READY -> COUNTDOWN -> START -> RUN -> OUTRUN (results), side ends CRASH and DNF.
import { SKI, SLEDS, type DisciplineId, type SkiParams, type SledId, type SledParams } from "../data/disciplines";
import { CERNA_STENA, SKI_GATES } from "../data/tracks/cernaStena";
import { KOTLINA } from "../data/tracks/kotlina";
import { DT, SIM_VERSION } from "../sim/const";
import type { Official } from "../sim/race";
import type { TrackFrame } from "../sim/track/frame";
import { frameFor } from "../sim/track/load";
import { buildGates, skiLine, type Gate } from "../sim/track/piste";
import type { InputFrame } from "../sim/types";
import { Recorder, quantize, type Replay } from "./replay";
import { isSled, skiRun, sledRun, type Pose, type Run } from "./run";

export type Phase = "MENU" | "READY" | "COUNTDOWN" | "START" | "RUN" | "OUTRUN" | "CRASH" | "DNF";
export type Mode = "manual" | "assisted";
export type SessionEvent = "beep" | "go" | "finish" | "crash" | "dnf";
/** Which ghost rides along: the reference rider, or the personal record replayed (plan ch. 15.2). */
export type GhostKind = "coach" | "pb";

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
  /** Input of the player's run, step by step (plan ch. 15.1). */
  readonly recorder = new Recorder();
  /** Record replayed as the ghost; null = the Coach. Checked with checkReplay before it is set. */
  ghostReplay: Replay | null = null;
  ghostKind: GhostKind = "coach";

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

  /** The replay ghost runs the recorded frames through a human run of the same mode. */
  private replayed(rep: Replay): Run {
    const run = this.make(rep.header.mode === "assisted", true);
    let i = 0;
    return { ...run, bot: () => rep.frames[Math.min(i, rep.frames.length - 1)], step: () => { if (i < rep.frames.length) run.step(rep.frames[i++]); } };
  }

  /** Header matches this discipline, mode, track and simulation, and the replay reproduces its time. */
  checkReplay(rep: Replay): boolean {
    const h = rep.header;
    if (h.discipline !== this.discipline || h.mode !== this.mode || h.trackId !== this.frame.recipe.id || h.simVersion !== SIM_VERSION) return false;
    const run = this.replayed(rep);
    for (let k = 0; k < rep.frames.length && !run.done(); k++) run.step(run.bot());
    if (!run.done()) return false;
    const o = run.official();
    return o.status === "finish" && o.timeMs === h.timeMs;
  }

  /** Encoded record of the finished run, null otherwise. */
  replay(): string | null {
    if (this.result?.status !== "finish" || this.botStart) return null;
    return this.recorder.encode({ discipline: this.discipline, mode: this.mode, trackId: this.frame.recipe.id, timeMs: this.result.timeMs });
  }

  /** Back to the start line, READY by default (restart) or MENU. */
  reset(phase: "READY" | "MENU" = "READY"): void {
    this.run = this.make(this.mode === "assisted", !this.botStart);
    const rep = this.ghostReplay;
    this.ghostKind = rep && rep.header.discipline === this.discipline && rep.header.mode === this.mode ? "pb" : "coach";
    this.ghost = this.ghostKind === "pb" ? this.replayed(rep!) : this.make(false, false);
    this.recorder.clear();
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
    // the Coach leaves when the player moves; the record replays from the first start step like the player
    if ((this.ghostKind === "pb" || this.run.moving() || this.phase !== "START") && !this.ghost.done()) {
      this.ghost.step(this.ghost.bot());
      this.ghostCur = this.ghost.pose();
    }
    if (this.phase === "OUTRUN") {
      this.run.outrun(DT, inp.buttons.action && this.discipline === "bob");
      this.cur = this.run.pose();
      return;
    }
    if (!this.running) return;
    // the record must hold exactly what the run got, so the run gets the quantised frame too
    inp = quantize(inp);
    this.recorder.push(inp);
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
