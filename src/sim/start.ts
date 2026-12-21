// Human start sequences (plan ch. 9.2). Pure and deterministic: they read the held buttons of each
// step and find the rising edges themselves, so a replay of held states reproduces the start exactly.
// The bot start (golden runs, Coach ghost) does not use this module.
import { DT } from "./const";
import { clamp, lerp } from "./math";
import type { SkiSim } from "./ski";
import type { SledSim } from "./sled";
import { NO_BUTTONS, type Buttons, type InputFrame } from "./types";

export type StartStage = "gate" | "poles" | "push" | "pull" | "paddle" | "done";

/** Start tuning (plan ch. 9.2). Values the plan leaves open are marked and listed in PROGRESS.md. */
export const START = Object.freeze({
  ski: { window: 3.0, poles: 4, lo: 0.35, hi: 0.6, tol: 0.2 },
  push: { ideal0: 0.4, ideal1: 0.24, ramp: 12, tol: 0.12, avg: 4, idle: 0.6, autoLoss: 0.08, blend: 0.4 },
  // the plan gives the paddle spacing only; tolerance as for push steps, the paddle phase ends 0.5 s after the last stroke
  pull: { period: 0.9, cycles: 3, gap: 0.38, tol: 0.12, idle: 0.5 },
});

export interface StartState {
  stage: StartStage;
  /** Time since the start tone [s]. */
  t: number;
  prev: Buttons;
  /** Time of the last counted tap [s], side of the last tap (-1 left, +1 right, 0 none). */
  lastTap: number;
  lastSide: number;
  taps: number;
  /** Score 0..1 of every counted tap. */
  qs: number[];
  /** Running start quality 0..1 (push run) or pull quality (luge). */
  q: number;
  /** Luge pull indicator 0..1 and how long it has been held [s]. */
  tension: number;
  pullT: number;
  pulling: boolean;
  /** Push sleds: loading time [s] (-1 not loaded) and whether the zone was overrun. */
  loadT: number;
  autoLoad: boolean;
  /** The action used to load is ignored until it is released. */
  holdMask: boolean;
  /** 0..1 multiplier of steering while it blends in. */
  steer: number;
}

export function createStart(kind: "ski" | "push" | "pull"): StartState {
  return {
    stage: kind === "ski" ? "gate" : kind, t: 0, prev: NO_BUTTONS, lastTap: 0, lastSide: 0, taps: 0, qs: [], q: 0,
    tension: 0, pullT: 0, pulling: false, loadT: -1, autoLoad: false, holdMask: false, steer: kind === "push" ? 0 : 1,
  };
}

interface Edges {
  action: boolean;
  released: boolean;
  side: number;
}

function edges(ss: StartState, b: Buttons): Edges {
  // buttons already held when the start began (pressed during the countdown) do not count
  const p = ss.t === 0 ? b : ss.prev;
  ss.prev = { action: b.action, tapL: b.tapL, tapR: b.tapR };
  const l = b.tapL && !p.tapL, r = b.tapR && !p.tapR;
  return { action: b.action && !p.action, released: !b.action && p.action, side: l ? -1 : r ? 1 : 0 };
}

const still = (inp: InputFrame): InputFrame => ({ cx: 0, cy: inp.cy, buttons: NO_BUTTONS });

/** Score of one pole push: 1 inside [lo, hi] after the previous one, 0 at tol beyond. The first push has no lower bound. */
export function poleScore(dt: number, first: boolean): number {
  const c = START.ski;
  const d = Math.max((first ? 0 : c.lo) - dt, dt - c.hi, 0);
  return clamp(1 - d / c.tol, 0, 1);
}

/**
 * Downhill start: the action leaves the gate (clock from s = 0), then up to 4 alternating pole pushes
 * within 3 s, each adding push * q. Returns the input for stepSki, or null while still in the gate.
 */
export function stepSkiStart(ss: StartState, sim: SkiSim, inp: InputFrame): InputFrame | null {
  const e = edges(ss, inp.buttons);
  ss.t += DT;
  if (ss.stage === "gate") {
    if (!e.action) return null;
    ss.stage = "poles";
    return still(inp);
  }
  if (ss.stage !== "poles") return inp;
  const st = sim.st;
  if (e.side !== 0) {
    const q = e.side === ss.lastSide ? 0 : poleScore(st.t - ss.lastTap, ss.taps === 0);
    st.v += sim.p.push * q;
    ss.qs.push(q);
    ss.taps += 1;
    ss.lastTap = st.t;
    ss.lastSide = e.side;
  }
  ss.q = ss.qs.length ? ss.qs.reduce((a, b) => a + b, 0) / ss.qs.length : 0;
  if (ss.taps >= START.ski.poles || st.t >= START.ski.window) ss.stage = "done";
  return still(inp);
}

/** Ideal spacing of push step n (0-based): 0.40 s shortening to 0.24 s over 12 steps. */
export function pushIdeal(n: number): number {
  const c = START.push;
  return lerp(c.ideal0, c.ideal1, Math.min(n, c.ramp) / c.ramp);
}

/**
 * Bob and skeleton push run: alternating taps are steps, the running quality q drives push_a.
 * The action loads inside the zone; past the zone the sled loads by itself and loses 8 % speed.
 * Expects a sled sim created with startQ 0; this function owns sim.startQ and sim.loadS until loaded.
 */
export function stepPushStart(ss: StartState, sim: SledSim, inp: InputFrame): InputFrame {
  const c = START.push;
  const e = edges(ss, inp.buttons);
  ss.t += DT;
  const st = sim.st;
  if (ss.stage === "push") {
    sim.loadS = Infinity;
    if (e.side !== 0) {
      const q = ss.taps === 0 ? 1 : e.side === ss.lastSide ? 0 : 1 - clamp(Math.abs(ss.t - ss.lastTap - pushIdeal(ss.taps - 1)) / c.tol, 0, 1);
      ss.qs.push(q);
      ss.taps += 1;
      ss.lastTap = ss.t;
      ss.lastSide = e.side;
    }
    const last = ss.qs.slice(-c.avg);
    ss.q = ss.taps === 0 || ss.t - ss.lastTap > c.idle ? 0 : last.reduce((a, b) => a + b, 0) / last.length;
    sim.startQ = ss.q;
    const [z0, z1] = sim.p.start.kind === "push" ? sim.p.start.load_s : [0, 0];
    if (e.action && st.s >= z0) {
      ss.holdMask = true;
    } else if (st.s > z1) {
      ss.autoLoad = true;
      st.vs *= 1 - c.autoLoss;
    } else {
      return { cx: 0, cy: 0, buttons: NO_BUTTONS };
    }
    sim.loadS = st.s;
    sim.startQ = 0;
    ss.loadT = ss.t;
    ss.stage = "done";
  }
  ss.steer = clamp((ss.t - ss.loadT) / c.blend, 0, 1);
  if (ss.holdMask && !inp.buttons.action) ss.holdMask = false;
  return { cx: inp.cx * ss.steer, cy: inp.cy, buttons: ss.holdMask ? NO_BUTTONS : inp.buttons };
}

/** Luge pull indicator: 0 -> 1 -> 0 once per period. */
export function pullTension(t: number): number {
  const f = (t / START.pull.period) % 1;
  return f < 0.5 ? 2 * f : 2 - 2 * f;
}

/**
 * Luge start: the held action tensions (indicator swings 0 -> 1 -> 0 every 0.9 s, at most three times),
 * the release gives v = pull_v * (0.7 + 0.3 q). Then 3 paddle strokes 0.38 s apart, each + paddle_dv * q_i.
 * Returns the input for stepSled, or null while the sled still stands at the handles.
 */
export function stepPullStart(ss: StartState, sim: SledSim, inp: InputFrame): InputFrame | null {
  const c = START.pull;
  const e = edges(ss, inp.buttons);
  ss.t += DT;
  const st = sim.st;
  const sp = sim.p.start;
  if (sp.kind !== "pull") return inp;
  if (ss.stage === "pull") {
    if (!ss.pulling) {
      if (!e.action) return null;
      ss.pulling = true;
      ss.pullT = 0;
    } else {
      ss.pullT += DT;
    }
    ss.tension = pullTension(ss.pullT);
    const over = ss.pullT >= c.period * c.cycles;
    if (!e.released && !over) return null;
    ss.q = over ? 0 : ss.tension;
    st.vs = sp.pull_v * (0.7 + 0.3 * ss.q);
    ss.stage = "paddle";
    ss.lastTap = ss.t;
    return still(inp);
  }
  if (ss.stage !== "paddle") return inp;
  if (e.side !== 0) {
    const q = 1 - clamp(Math.abs(ss.t - ss.lastTap - c.gap) / c.tol, 0, 1);
    st.vs += sp.paddle_dv * q;
    ss.qs.push(q);
    ss.taps += 1;
    ss.lastTap = ss.t;
  }
  if (ss.taps >= sp.paddles || ss.t - ss.lastTap > c.gap + c.tol) ss.stage = "done";
  return still(inp);
}
