// Skier physics (plan ch. 6). Port of refsim simulate_ski: keep the order of
// operations line by line, reordering expressions changes rounding and breaks golden values.
import type { SkiParams } from "../data/disciplines";
import { D2R, DT, G, RHO } from "./const";
import { clamp, lerp, sign } from "./math";
import type { TrackFrame } from "./track/frame";
import { surfaceY, type Gate } from "./track/piste";
import type { Crash, InputFrame, Jump, RunResult } from "./types";

/** Independent assists (plan ch. 9.3). Game mode "assisted" turns all on. */
export interface SkiAssists {
  /** a_cmd limited to 0.97·carve. */
  clampSkid: boolean;
  /** Prejump quality at least 0.8 without a press. */
  autoPrejump: boolean;
  /** Hard landing never crashes. */
  softLanding: boolean;
  /** Net bounces the skier back instead of a crash (not in refsim). */
  netBounce: boolean;
}

export const NO_ASSISTS: Readonly<SkiAssists> = Object.freeze({
  clampSkid: false, autoPrejump: false, softLanding: false, netBounce: false,
});

export const ALL_ASSISTS: Readonly<SkiAssists> = Object.freeze({
  clampSkid: true, autoPrejump: true, softLanding: true, netBounce: true,
});

export interface SkiState {
  // kinematics
  s: number;
  u: number;
  v: number;
  psi: number;
  cx: number;
  post: number;
  t: number;
  steps: number;
  // flight
  air: boolean;
  vh: number;
  vy: number;
  yAir: number;
  preQ: number;
  preT: number;
  landT: number;
  absorbTh: number | null;
  jumpS0: number;
  jumpT0: number;
  prevAction: boolean;
  // derived each step (HUD, camera)
  aN: number;
  aLat: number;
  skid: number;
  gLoad: number;
  off: boolean;
  /** Last landing impact speed [m/s] and jump length [m]. */
  lastJump: Jump | null;
  // bookkeeping
  gi: number;
  gatePassed: boolean[];
  splits: number[];
  vmax: number;
  gmax: number;
  missed: number;
  jumps: Jump[];
  skidTime: number;
  tuckTime: number;
  netHits: number;
  crash: Crash | null;
  finished: boolean;
  timeExact: number;
  done: boolean;
}

export interface SkiSim {
  frame: TrackFrame;
  p: SkiParams;
  gates: Gate[];
  assists: SkiAssists;
  sFin: number;
  splitS: number[];
  st: SkiState;
}

export function createSkiSim(frame: TrackFrame, p: SkiParams, gates: Gate[], assists: SkiAssists = NO_ASSISTS, pushes = 3.2): SkiSim {
  const sFin = frame.sOf(frame.recipe.finish);
  return {
    frame, p, gates, assists, sFin,
    splitS: [0.25, 0.5, 0.75].map((f) => sFin * f),
    st: initialSkiState(p, gates.length, pushes),
  };
}

export function initialSkiState(p: SkiParams, nGates: number, pushes = 3.2): SkiState {
  return {
    s: 0.0, u: 0.0, v: p.v0 + p.push * pushes, psi: 0.0, cx: 0.0, post: 0.0, t: 0.0, steps: 0,
    air: false, vh: 0.0, vy: 0.0, yAir: 0.0, preQ: 0.0, preT: -9.0, landT: -9.0, absorbTh: null,
    jumpS0: 0.0, jumpT0: 0.0, prevAction: false,
    aN: 0, aLat: 0, skid: 0, gLoad: 1, off: false, lastJump: null,
    gi: 0, gatePassed: new Array(nGates).fill(false), splits: [], vmax: 0.0, gmax: 0.0, missed: 0,
    jumps: [], skidTime: 0.0, tuckTime: 0.0, netHits: 0, crash: null, finished: false, timeExact: 0, done: false,
  };
}

/** Advance the skier by one step DT. The only place where SkiState changes. */
export function stepSki(sim: SkiSim, inp: InputFrame): void {
  const st = sim.st;
  if (st.done) return;
  const { frame, p, gates, assists } = sim;
  const sFin = sim.sFin;
  let s = st.s, u = st.u, v = st.v, psi = st.psi;
  const sPrev = s;
  const brake = Math.max(-inp.cy, 0.0);
  const prejump = inp.buttons.action && !st.prevAction;
  st.prevAction = inp.buttons.action;
  const th = frame.theta(s);
  const kap = frame.kappa(s);
  const cf = frame.prop("cf", s) * D2R;
  const W = frame.prop("W", s);
  const grip = frame.prop("grip", s);
  // posture and centre of mass
  const tgt = clamp(inp.cy, 0.0, 1.0);
  st.post += clamp(tgt - st.post, -DT / p.t_post, DT / p.t_post);
  const post = st.post;
  const rate = lerp(p.rate_up, p.rate_tuck, post);
  st.cx += clamp(inp.cx - st.cx, -rate * DT, rate * DT);
  const cx = st.cx;
  if (prejump) st.preT = st.t;
  if (!st.air) {
    const vs = v * Math.cos(psi);
    let aN = G * Math.cos(th) * Math.cos(cf) - vs * vs * frame.dtheta(s);
    if (aN <= 0.0 && v > 8.0 && st.t - st.landT > 0.25 && st.absorbTh === null) {
      // edge: without a prejump take off now, with a prejump the skier absorbs the edge
      const dtp = st.t - st.preT;
      let preQ = 0.15 <= dtp && dtp <= 0.45 ? 1.0 : 0.05 <= dtp && dtp <= 0.6 ? 0.5 : 0.0;
      if (assists.autoPrejump) preQ = Math.max(preQ, 0.8);
      st.preQ = preQ;
      st.absorbTh = th + preQ * p.prejump_deg * D2R;
    }
    if (st.absorbTh !== null && (th >= st.absorbTh || frame.dtheta(s) <= 0.0)) {
      if (aN <= 0.0) {
        st.air = true;
        st.vh = v * Math.cos(th);
        st.vy = -v * Math.sin(th);
        st.yAir = frame.yc(s) - u * Math.tan(cf) + 0.02;
        st.jumpS0 = s;
        st.jumpT0 = st.t;
      }
      st.absorbTh = null;
    }
    if (!st.air) {
      aN = Math.max(aN, 0.0);
      const hold = skiHold(p, post, aN, grip);
      const rMin = p.R_sc * Math.cos(lerp(p.phi_up, p.phi_tuck, post) * D2R);
      const carve = Math.min(hold, (v * v) / rMin);
      let aCmd = sign(cx) * Math.pow(Math.abs(cx), 1.3) * lerp(p.A_up, p.A_tuck, post);
      if (assists.clampSkid) aCmd = clamp(aCmd, -0.97 * carve, 0.97 * carve);
      let skid: number, aLat: number;
      if (Math.abs(aCmd) > carve) {
        skid = clamp((Math.abs(aCmd) - carve) / Math.max(carve, 0.1), 0.0, 1.0);
        aLat = sign(aCmd) * Math.min(Math.abs(aCmd), carve * p.over);
        st.skidTime += DT;
      } else {
        skid = 0.0;
        aLat = aCmd;
      }
      const aGam = G * Math.cos(th) * Math.sin(cf);
      const omega = (aLat + aGam) / Math.max(v, 3.0);
      const sDot = (v * Math.cos(psi)) / (1.0 + kap * u);
      const off = Math.abs(u) > W / 2.0;
      const mu = off ? p.mu_off : p.mu;
      const CdA = lerp(p.CdA_up, p.CdA_tuck, post);
      const drag = ((RHO * CdA) / (2.0 * p.m)) * v * v;
      const aLong = G * Math.sin(th) * Math.cos(psi) + aGam * Math.sin(psi)
        - mu * aN - drag - p.k_carve * Math.abs(aLat)
        - p.k_skid * skid * carve - brake * p.a_brake;
      v = Math.max(v + aLong * DT, 0.5);
      psi += (omega + kap * sDot) * DT;
      u += v * Math.sin(psi) * DT;
      s += sDot * DT;
      const gLoad = Math.hypot(aN, aLat) / G;
      st.gmax = Math.max(st.gmax, gLoad);
      if (post > 0.9) st.tuckTime += DT;
      st.aN = aN;
      st.aLat = aLat;
      st.skid = skid;
      st.gLoad = gLoad;
      st.off = off;
      if (Math.abs(u) > W / 2.0 + p.off_margin) {
        if (assists.netBounce) {
          u = sign(u) * (W / 2.0);
          v = 8.0;
          psi = 0.0;
          st.netHits += 1;
        } else {
          st.crash = { kind: "net", s, u, v };
          st.done = true;
          return;
        }
      }
    }
  }
  if (st.air) {
    const sp = Math.hypot(st.vh, st.vy);
    const ad = ((RHO * p.CdA_air) / (2.0 * p.m)) * sp;
    st.vh -= ad * st.vh * DT;
    st.vy -= (G + ad * st.vy) * DT;
    st.yAir += st.vy * DT;
    const sDot = (st.vh * Math.cos(psi)) / (Math.cos(th) * (1.0 + kap * u));
    psi += kap * sDot * DT;
    u += st.vh * Math.sin(psi) * DT;
    s += sDot * DT;
    st.aN = 0;
    st.aLat = 0;
    st.skid = 0;
    st.gLoad = 0;
    const yG = surfaceY(frame, s, u);
    if (st.yAir <= yG) {
      const ths = frame.theta(s);
      const vT = st.vh * Math.cos(ths) - st.vy * Math.sin(ths);
      const vImp = Math.max(0.0, -(st.vh * Math.sin(ths) + st.vy * Math.cos(ths)));
      v = vT * (1.0 - p.c_land * clamp(vImp / 8.0, 0.0, 1.0));
      st.air = false;
      st.landT = st.t;
      const jump: Jump = { s: st.jumpS0, length: s - st.jumpS0, air: st.t - st.jumpT0, vImp, pre: st.preQ };
      st.jumps.push(jump);
      st.lastJump = jump;
      if (vImp > p.v_imp_crash && !assists.softLanding) {
        st.crash = { kind: "landing", s, u, v: vImp };
        st.done = true;
        return;
      }
    }
  }
  st.t += DT;
  st.steps += 1;
  while (st.gi < gates.length && s >= gates[st.gi].s) {
    const g = gates[st.gi];
    if (Math.abs(u - g.u) > g.half) st.missed += 1;
    else st.gatePassed[st.gi] = true;
    st.gi += 1;
  }
  while (st.splits.length < sim.splitS.length && s >= sim.splitS[st.splits.length]) {
    st.splits.push(st.t);
  }
  st.vmax = Math.max(st.vmax, v);
  st.s = s;
  st.u = u;
  st.v = v;
  st.psi = psi;
  if (s >= sFin) {
    st.finished = true;
    st.timeExact = st.t - DT + (DT * (sFin - sPrev)) / (s - sPrev);
    st.done = true;
  } else if (st.t >= 180.0) {
    st.done = true;
  }
}

export function skiHold(p: SkiParams, post: number, aN: number, grip: number): number {
  return lerp(p.H_up, p.H_tuck, post) * grip * clamp(aN / G, 0.3, 1.6);
}

/** Skier height (ground or flight) for rendering. */
export function skiY(sim: SkiSim): number {
  const st = sim.st;
  return st.air ? st.yAir : surfaceY(sim.frame, st.s, st.u);
}

export function skiResult(sim: SkiSim): RunResult {
  const st = sim.st;
  return {
    finished: st.finished && st.crash === null,
    crash: st.crash,
    time: st.t,
    timeExact: st.finished ? st.timeExact : st.t,
    splits: st.splits.slice(),
    vmax: st.vmax * 3.6,
    vFin: st.v * 3.6,
    gmax: st.gmax,
    missed: st.missed,
    jumps: st.jumps.slice(),
    steps: st.steps,
  };
}
