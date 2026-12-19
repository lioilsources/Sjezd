// Uniform wrapper around the two simulations (piste, trough) for session, camera and HUD.
import type { DisciplineId, SkiParams, SledId, SledParams } from "../data/disciplines";
import { botInput, skiBot, sledBot } from "../sim/bot";
import { G } from "../sim/const";
import { clamp, lerp } from "../sim/math";
import { ALL_ASSISTS, createSkiSim, NO_ASSISTS, skiResult, skiY, stepSki } from "../sim/ski";
import { createSledSim, sledResult, sledTime, stepSled } from "../sim/sled";
import type { TrackFrame } from "../sim/track/frame";
import type { Gate } from "../sim/track/piste";
import { troughSurface } from "../sim/track/trough";
import { input, type InputFrame, type RunResult } from "../sim/types";

/** Interpolatable pose for rendering. lat, h, beta are signed to the right of the axis. */
export interface Pose {
  s: number;
  /** Lateral offset from the axis [m]. */
  lat: number;
  /** Piste: absolute height. Trough: height above the floor along the axis normal. */
  y: number;
  /** Trough surface angle [rad], + = wall on the right. */
  beta: number;
  psi: number;
  v: number;
  post: number;
  lean: number;
  cx: number;
  air: boolean;
  vh: number;
  vy: number;
}

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    s: lerp(a.s, b.s, t), lat: lerp(a.lat, b.lat, t), y: lerp(a.y, b.y, t), beta: lerp(a.beta, b.beta, t),
    psi: lerp(a.psi, b.psi, t), v: lerp(a.v, b.v, t), post: lerp(a.post, b.post, t), lean: lerp(a.lean, b.lean, t),
    cx: lerp(a.cx, b.cx, t), air: b.air, vh: lerp(a.vh, b.vh, t), vy: lerp(a.vy, b.vy, t),
  };
}

/** Live numbers for the HUD. */
export interface Live {
  time: number;
  gLoad: number;
  splits: readonly number[];
  gatesPassed: number;
  missed: number;
  lastJump: number | null;
  skid: boolean;
  air: boolean;
  pushing: boolean;
  stab: boolean;
  hits: number;
  /** A wall was touched within the last 0.4 s. */
  hitNow: boolean;
}

export interface Run {
  readonly sFin: number;
  step(inp: InputFrame): void;
  /** Reference rider input for the current state. */
  bot(): InputFrame;
  pose(): Pose;
  live(): Live;
  done(): boolean;
  result(): RunResult;
}

export function skiRun(frame: TrackFrame, p: SkiParams, gates: Gate[], line: (s: number) => number, assisted: boolean): Run {
  const sim = createSkiSim(frame, p, gates, assisted ? ALL_ASSISTS : NO_ASSISTS);
  const st = sim.st;
  const bot = skiBot(frame, p, line);
  return {
    sFin: sim.sFin,
    step: (inp) => {
      // plan ch. 9.3: the assisted guide adds 0.6 x reference steering
      stepSki(sim, assisted ? { ...inp, cx: clamp(inp.cx + 0.6 * bot(st).cx, -1.0, 1.0) } : inp);
    },
    bot: () => botInput(bot(st)),
    pose: () => ({
      s: st.s, lat: st.u, y: skiY(sim), beta: 0, psi: st.psi, v: st.air ? Math.hypot(st.vh, st.vy) : st.v,
      post: st.post, lean: Math.atan2(st.aLat, G), cx: st.cx, air: st.air, vh: st.vh, vy: st.vy,
    }),
    live: () => ({
      time: st.t, gLoad: st.gLoad, splits: st.splits, gatesPassed: st.gatePassed.filter(Boolean).length, missed: st.missed,
      lastJump: st.lastJump ? st.lastJump.length : null, skid: st.skid > 0, air: st.air,
      pushing: false, stab: false, hits: 0, hitNow: false,
    }),
    done: () => st.done,
    result: () => skiResult(sim),
  };
}

export function sledRun(frame: TrackFrame, p: SledParams, assisted: boolean): Run {
  const sim = createSledSim(frame, p, { damping: assisted });
  const st = sim.st;
  const bot = sledBot(frame, p);
  return {
    sFin: sim.sFin,
    step: (inp) => stepSled(sim, inp),
    bot: () => {
      const o = bot(st);
      return input(o.cx, o.cy);
    },
    pose: () => {
      const g = troughSurface(frame, st.s, st.u);
      return {
        s: st.s, lat: g.lat, y: g.h, beta: g.beta, psi: Math.atan2(st.vu, st.vs), v: Math.hypot(st.vs, st.vu),
        post: st.posture, lean: 0, cx: st.cx, air: false, vh: 0, vy: 0,
      };
    },
    live: () => ({
      time: sledTime(st), gLoad: st.gLoad, splits: st.splits, gatesPassed: 0, missed: 0, lastJump: null, skid: false, air: false,
      pushing: st.pushing, stab: st.stab, hits: st.hits, hitNow: st.hits > 0 && st.t - st.hitT < 0.4,
    }),
    done: () => st.done,
    result: () => sledResult(sim),
  };
}

export function isSled(d: DisciplineId): d is SledId {
  return d !== "sjezd";
}
