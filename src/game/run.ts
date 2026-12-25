// Uniform wrapper around the two simulations (piste, trough) for session, camera and HUD.
import type { DisciplineId, SkiParams, SledId, SledParams } from "../data/disciplines";
import { botInput, skiBot, sledBot } from "../sim/bot";
import { G } from "../sim/const";
import { clamp, lerp } from "../sim/math";
import { ALL_ASSISTS, createSkiSim, NO_ASSISTS, skiResult, skiY, stepSki } from "../sim/ski";
import { official, type Official } from "../sim/race";
import { createSledSim, sledResult, sledTime, stepSled } from "../sim/sled";
import { createStart, stepPullStart, stepPushStart, stepSkiStart, type StartState } from "../sim/start";
import type { TrackFrame } from "../sim/track/frame";
import { surfaceY, type Gate } from "../sim/track/piste";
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
  /** Feel inputs for camera, particles and sound (M4). */
  /** Simulation clock [s], drives the deterministic camera shake. */
  clock: number;
  /** Normal acceleration [m/s^2] (compression, blade rattle). */
  aN: number;
  /** Lateral acceleration [m/s^2] (edge noise). */
  aLat: number;
  /** Skid amount (0 = carving). */
  skidAmt: number;
  /** Surface grip (< 1 = ice plate on the piste). */
  grip: number;
  /** Lateral speed of the last wall touch [m/s] and its age [s]. */
  hitV: number;
  hitAge: number;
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
  /** The rider has left the start position (the Coach ghost leaves with them). */
  moving(): boolean;
  /** Human start sequence, null for a bot start. */
  readonly start: StartState | null;
  /** Start sequence finished (always true for a bot start). */
  started(): boolean;
  official(): Official;
  /** After the finish: roll out with automatic braking (plan ch. 9.1 OUTRUN). */
  outrun(dt: number, brake: boolean): void;
}

/** Automatic braking after the finish [m/s^2], and with the bob brake held. */
const OUTRUN_DECEL = 6.0;
const OUTRUN_BRAKE = 12.0;

/** Rolls the finished pose on along the track; height comes from the surface function. */
function outrunner(base: () => Pose, surf: (s: number, lat: number) => Pose) {
  let o: Pose | null = null;
  return {
    step(dt: number, brake: boolean) {
      if (!o) o = base();
      const v = Math.max(0, o.v - (brake ? OUTRUN_BRAKE : OUTRUN_DECEL) * dt);
      const s = o.s + v * dt;
      const lat = o.lat * Math.exp(-0.8 * dt);
      o = { ...surf(s, lat), v, cx: 0, post: o.post * Math.exp(-2 * dt), psi: o.psi * Math.exp(-2 * dt) };
    },
    pose: (): Pose | null => o,
  };
}

export function skiRun(frame: TrackFrame, p: SkiParams, gates: Gate[], line: (s: number) => number, assisted: boolean, human = false): Run {
  // a human leaves the gate at v0 and adds the pole pushes; the bot starts at v0 + 3.2 push
  const sim = createSkiSim(frame, p, gates, assisted ? ALL_ASSISTS : NO_ASSISTS, human ? 0 : 3.2);
  const st = sim.st;
  const bot = skiBot(frame, p, line);
  const start = human ? createStart("ski") : null;
  let dnfS: number | null = null;
  const pose = (): Pose => ({
    s: st.s, lat: st.u, y: skiY(sim), beta: 0, psi: st.psi, v: st.air ? Math.hypot(st.vh, st.vy) : st.v,
    post: st.post, lean: Math.atan2(st.aLat, G), cx: st.cx, air: st.air, vh: st.vh, vy: st.vy,
  });
  const out = outrunner(pose, (s, lat) => ({ ...pose(), s, lat, y: surfaceY(frame, s, lat), air: false, lean: 0 }));
  return {
    sFin: sim.sFin,
    start,
    step: (inp) => {
      if (st.done || dnfS !== null) return;
      if (start) {
        const i = stepSkiStart(start, sim, inp);
        if (!i) return;
        inp = i;
      }
      // plan ch. 9.3: the assisted guide adds 0.6 x reference steering
      stepSki(sim, assisted ? { ...inp, cx: clamp(inp.cx + 0.6 * bot(st).cx, -1.0, 1.0) } : inp);
      if (!assisted && st.missed > 0) dnfS = gates[st.gi - 1]?.s ?? st.s;
    },
    bot: () => botInput(bot(st)),
    pose: () => out.pose() ?? pose(),
    moving: () => st.steps > 0,
    started: () => !start || start.stage === "done",
    official: () => official(skiResult(sim), true, assisted, dnfS, st.s),
    outrun: (dt, brake) => out.step(dt, brake),
    live: () => ({
      time: st.t, gLoad: st.gLoad, splits: st.splits, gatesPassed: st.gatePassed.filter(Boolean).length, missed: st.missed,
      lastJump: st.lastJump ? st.lastJump.length : null, skid: st.skid > 0, air: st.air,
      pushing: false, stab: false, hits: 0, hitNow: false,
      clock: st.t, aN: st.aN, aLat: st.aLat, skidAmt: st.skid, grip: frame.prop("grip", Math.min(st.s, frame.length - 1)),
      hitV: 0, hitAge: 99,
    }),
    done: () => st.done || dnfS !== null,
    result: () => skiResult(sim),
  };
}

export function sledRun(frame: TrackFrame, p: SledParams, assisted: boolean, human = false): Run {
  const sim = createSledSim(frame, p, { damping: assisted }, human ? 0 : undefined);
  const st = sim.st;
  const bot = sledBot(frame, p);
  const pull = p.start.kind === "pull";
  const start = human ? createStart(pull ? "pull" : "push") : null;
  const surf = (s: number, u: number): Pose => {
    const g = troughSurface(frame, s, u);
    return {
      s, lat: g.lat, y: g.h, beta: g.beta, psi: Math.atan2(st.vu, st.vs), v: Math.hypot(st.vs, st.vu),
      post: st.posture, lean: 0, cx: st.cx, air: false, vh: 0, vy: 0,
    };
  };
  const out = outrunner(() => surf(st.s, st.u), (s, u) => surf(s, u));
  return {
    sFin: sim.sFin,
    start,
    step: (inp) => {
      if (start) {
        const i = start.stage === "pull" || start.stage === "paddle" ? stepPullStart(start, sim, inp) : stepPushStart(start, sim, inp);
        if (!i) return;
        inp = i;
      }
      stepSled(sim, inp);
    },
    bot: () => {
      const o = bot(st);
      return input(o.cx, o.cy);
    },
    pose: () => out.pose() ?? surf(st.s, st.u),
    moving: () => st.steps > 0,
    started: () => !start || start.stage === "done",
    official: () => official(sledResult(sim), false, assisted, null, st.s),
    outrun: (dt, brake) => out.step(dt, brake),
    live: () => ({
      time: sledTime(st), gLoad: st.gLoad, splits: st.splits, gatesPassed: 0, missed: 0, lastJump: null, skid: false, air: false,
      pushing: st.pushing, stab: st.stab, hits: st.hits, hitNow: st.hits > 0 && st.t - st.hitT < 0.4,
      clock: st.t, aN: st.gLoad * G, aLat: 0, skidAmt: 0, grip: 1, hitV: st.hitV, hitAge: st.hits > 0 ? st.t - st.hitT : 99,
    }),
    done: () => st.done,
    result: () => sledResult(sim),
  };
}

export function isSled(d: DisciplineId): d is SledId {
  return d !== "sjezd";
}
