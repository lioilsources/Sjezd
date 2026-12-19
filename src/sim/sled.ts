// Sled physics in the ice trough (plan ch. 8): bob, skeleton, luge. Port of refsim simulate_sled:
// keep the order of operations line by line, reordering changes rounding and breaks golden values.
import { TROUGH, type SledParams } from "../data/disciplines";
import { D2R, DT, G, RHO } from "./const";
import { clamp, lerp, sign } from "./math";
import type { TrackFrame } from "./track/frame";
import { troughProfile } from "./track/trough";
import type { Crash, InputFrame, RunResult } from "./types";

export interface SledAssists {
  /** Extra lateral damping (plan ch. 8.1 point 5). */
  damping: boolean;
}

/** Held stabilisation: extra damping [1/s] and braking [m/s^2] (plan ch. 8.2, not in refsim). */
const STAB_LAT = 3.0;
const STAB_BRAKE = 1.5;
/** Start quality of the bot start. */
const BOT_START_Q = 0.85;

export interface SledState {
  s: number;
  u: number;
  vs: number;
  vu: number;
  cx: number;
  t: number;
  steps: number;
  // derived each step (HUD, camera)
  pushing: boolean;
  gLoad: number;
  beta: number;
  stab: boolean;
  /** Aero posture eased for the camera only, physics uses the raw input. */
  posture: number;
  /** Time and lateral speed (signed, + right) of the last wall touch. */
  hitT: number;
  hitV: number;
  // bookkeeping
  tClock: number | null;
  tClockExact: number;
  vClock: number;
  splits: number[];
  vmax: number;
  gmax: number;
  betaMax: number;
  hits: number;
  lipHits: number;
  crash: Crash | null;
  finished: boolean;
  timeExact: number;
  done: boolean;
}

export interface SledSim {
  frame: TrackFrame;
  p: SledParams;
  assists: SledAssists;
  startQ: number;
  loadS: number;
  sFin: number;
  sClock: number;
  splitS: number[];
  st: SledState;
}

export function createSledSim(frame: TrackFrame, p: SledParams, assists: SledAssists = { damping: false }, startQ = BOT_START_Q): SledSim {
  const sFin = frame.sOf(frame.recipe.finish);
  const sClock = frame.recipe.clock;
  const pull = p.start.kind === "pull";
  let vs = 0.5, loadS = 0.0;
  if (p.start.kind === "pull") vs = p.start.pull_v * (0.7 + 0.3 * startQ) + p.start.paddles * p.start.paddle_dv * startQ;
  else loadS = lerp(p.start.load_s[0], p.start.load_s[1], 0.6);
  return {
    frame, p, assists, startQ, loadS, sFin, sClock,
    splitS: [0.25, 0.5, 0.75].map((f) => sClock + (sFin - sClock) * f),
    st: {
      s: 0.0, u: 0.0, vs, vu: 0.0, cx: 0.0, t: 0.0, steps: 0,
      pushing: !pull, gLoad: 1, beta: 0, stab: false, posture: 0, hitT: -9, hitV: 0,
      tClock: null, tClockExact: 0, vClock: 0, splits: [], vmax: 0.0, gmax: 0.0, betaMax: 0.0, hits: 0, lipHits: 0,
      crash: null, finished: false, timeExact: 0, done: false,
    },
  };
}

/** Advance the sled by one step DT. The only place where SledState changes. */
export function stepSled(sim: SledSim, inp: InputFrame): void {
  const st = sim.st;
  if (st.done) return;
  const { frame, p } = sim;
  const uW = TROUGH.W / 2.0 - p.half;
  const kD = (RHO * p.CdA) / (2.0 * p.m);
  const kA = (RHO * p.CdA_aero) / (2.0 * p.m);
  let s = st.s, vs = st.vs;
  const u = st.u, vu = st.vu;
  const sPrev = s;
  const th = frame.theta(s);
  const kap = frame.kappa(s);
  const b = frame.bank(s);
  const rho = frame.prop("rho", s, 0.0);
  const out = sign(kap);
  const pushing = s < sim.loadS;
  const inCx = pushing ? 0.0 : inp.cx;
  const aero = pushing ? 0.0 : clamp(inp.cy * p.aeroDir, 0.0, 1.0);
  const stab = !pushing && p.stabilize && inp.buttons.action;
  st.cx += (clamp(inCx, -1.0, 1.0) - st.cx) * Math.min(1.0, DT / p.tau);
  let w = u * out;
  let vw = vu * out;
  const { beta, d, onArc, wLip } = troughProfile(w, b, rho, uW);
  const ak = Math.abs(kap);
  const kEff = ak / (1.0 + ak * d);
  const aC = vs * vs * kEff;
  const gp = G * Math.cos(th);
  const aN = aC * Math.sin(beta) + gp * Math.cos(beta) + (onArc ? (vw * vw) / rho : 0.0);
  const sp = Math.hypot(vs, vu);
  let steer = st.cx * out * p.A_steer * Math.min(1.0, aN / G);
  if (sim.assists.damping) steer += clamp(-1.2 * vw, -1.0, 1.0) * p.A_steer * 0.5;
  const kdrag = lerp(kD, kA, aero);
  const cLat = stab ? p.c_lat + STAB_LAT : p.c_lat;
  const aW = aC * Math.cos(beta) - gp * Math.sin(beta) + steer - cLat * vw - (p.mu * aN * vw) / Math.max(sp, 1.0);
  let aS = G * Math.sin(th) - kEff * vs * vw * Math.cos(beta) - (p.mu * aN * vs) / Math.max(sp, 1.0)
    - kdrag * sp * vs - p.eta * Math.abs(steer);
  if (pushing && p.start.kind === "push") aS += p.start.push_a * sim.startQ * Math.max(0.0, 1.0 - vs / p.start.push_cap);
  if (stab) aS -= STAB_BRAKE;
  vs = Math.max(vs + aS * DT, 0.3);
  vw += aW * DT;
  w += vw * DT;
  s += (vs / (1.0 + ak * d)) * DT;
  // walls
  if (w > wLip) {
    w = wLip;
    if (vw > 0.0) {
      if (b > 0.5 && vw > p.v_flip) st.crash = { kind: "flip", s, u: w * out, v: vw };
      else if (b <= 0.5 && vw > p.v_crash) st.crash = { kind: "crash", s, u: w * out, v: vw };
      hit(st, vw * out);
      if (b > 0.5) st.lipHits += 1;
      vs *= 1.0 - Math.max(TROUGH.c_hit_min, TROUGH.c_hit * Math.abs(vw));
      vw = -TROUGH.e_wall * vw;
    }
  }
  if (w < -uW) {
    w = -uW;
    if (vw < 0.0) {
      if (-vw > p.v_crash) st.crash = { kind: "innerCrash", s, u: w * out, v: -vw };
      hit(st, vw * out);
      vs *= 1.0 - Math.max(TROUGH.c_hit_min, TROUGH.c_hit * Math.abs(vw));
      vw = -TROUGH.e_wall * vw;
    }
  }
  if (beta > 60 * D2R && aN < 0.2 * G) st.crash = { kind: "wallFall", s, u: w * out, v: Math.abs(vw) };
  st.t += DT;
  st.steps += 1;
  if (st.tClock === null && s >= sim.sClock) {
    st.tClock = st.t;
    st.tClockExact = st.t - DT + (DT * (sim.sClock - sPrev)) / (s - sPrev);
    st.vClock = vs;
  }
  while (st.tClock !== null && st.splits.length < sim.splitS.length && s >= sim.splitS[st.splits.length]) {
    st.splits.push(st.t - st.tClock);
  }
  st.vmax = Math.max(st.vmax, sp);
  st.gmax = Math.max(st.gmax, aN / G);
  st.betaMax = Math.max(st.betaMax, beta);
  st.s = s;
  st.u = w * out;
  st.vs = vs;
  st.vu = vw * out;
  st.pushing = s < sim.loadS;
  st.gLoad = aN / G;
  st.beta = beta;
  st.stab = stab;
  st.posture += clamp(aero - st.posture, -DT / 0.35, DT / 0.35);
  if (st.crash) {
    st.done = true;
  } else if (s >= sim.sFin) {
    st.finished = true;
    st.timeExact = st.t - DT + (DT * (sim.sFin - sPrev)) / (s - sPrev) - st.tClockExact;
    st.done = true;
  } else if (st.t >= 180.0) {
    st.done = true;
  }
}

function hit(st: SledState, v: number): void {
  st.hits += 1;
  st.hitT = st.t;
  st.hitV = v;
}

/** Clock time [s], zero before the clock starts. */
export function sledTime(st: SledState): number {
  return st.tClock === null ? 0 : st.t - st.tClock;
}

export function sledResult(sim: SledSim): RunResult {
  const st = sim.st;
  return {
    finished: st.finished && st.crash === null,
    crash: st.crash,
    time: sledTime(st),
    timeExact: st.finished ? st.timeExact : sledTime(st),
    splits: st.splits.slice(),
    vmax: st.vmax * 3.6,
    vFin: st.vs * 3.6,
    gmax: st.gmax,
    missed: 0,
    jumps: [],
    hits: st.hits,
    lipHits: st.lipHits,
    betaMax: st.betaMax / D2R,
    vClock: st.vClock * 3.6,
    steps: st.steps,
  };
}
